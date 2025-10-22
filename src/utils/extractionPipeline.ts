import { ExtractedData } from "@/services/openaiService";
import { ExtractedItem, TranscriptMetadata } from "@/types/appState";

export type ExtractionSourceType = "text" | "audio-file" | "live-recording" | "fireflies";

interface PersistExtractionOptions {
  extractedData: ExtractedData;
  fileName: string;
  sourceType: ExtractionSourceType;
  addProcessedTranscript: (
    metadata: Omit<TranscriptMetadata, "id" | "processedAt">
  ) => string;
  addExtractedItems: (items: Omit<ExtractedItem, "id" | "extractedAt">[]) => void;
  processingConfidence?: number;
  durationOverride?: string;
}

interface PersistExtractionResult {
  transcriptId: string;
  totalItems: number;
  counts: {
    tasks: number;
    events: number;
    ideas: number;
    contacts: number;
  };
}

const sanitizeFileName = (fileName: string) => {
  if (!fileName) {
    return "Untitled Transcript";
  }

  return fileName.replace(/\.[^/.]+$/, "");
};

const normalizeTaskPriority = (priority?: string): ExtractedItem["priority"] => {
  if (priority === "low" || priority === "medium" || priority === "high") {
    return priority;
  }

  return "medium";
};

const sourceTypeToTranscriptType: Record<ExtractionSourceType, TranscriptMetadata["type"]> = {
  text: "meeting",
  "audio-file": "meeting",
  "live-recording": "voice-memo",
  fireflies: "meeting",
};

const defaultDurationForSource: Record<ExtractionSourceType, string> = {
  text: "N/A",
  "audio-file": "Unknown",
  "live-recording": "Unknown",
  fireflies: "Unknown",
};

export const persistExtractionResults = ({
  extractedData,
  fileName,
  sourceType,
  addProcessedTranscript,
  addExtractedItems,
  processingConfidence = 85,
  durationOverride,
}: PersistExtractionOptions): PersistExtractionResult => {
  const tasks = Array.isArray(extractedData.tasks) ? extractedData.tasks : [];
  const events = Array.isArray(extractedData.events) ? extractedData.events : [];
  const ideas = Array.isArray(extractedData.ideas) ? extractedData.ideas : [];
  const contacts = Array.isArray(extractedData.contacts) ? extractedData.contacts : [];

  const validContacts = contacts.filter((contact) => {
    const hasEmail = typeof contact.email === "string" && contact.email.trim().length > 0;
    const hasPhone = typeof contact.phone === "string" && contact.phone.trim().length > 0;
    return hasEmail || hasPhone;
  });

  const totalItems = tasks.length + events.length + ideas.length + validContacts.length;

  const transcriptId = addProcessedTranscript({
    name: sanitizeFileName(fileName),
    duration: durationOverride ?? defaultDurationForSource[sourceType],
    type: sourceTypeToTranscriptType[sourceType],
    extractedItemCount: totalItems,
    processingConfidence,
  });

  const normalizedItems: Omit<ExtractedItem, "id" | "extractedAt">[] = [
    ...tasks.map((task) => ({
      type: "task" as const,
      title: task.title,
      description: task.description,
      category: "Business" as const,
      priority: normalizeTaskPriority(task.priority),
      dueDate: task.dueDate,
      assignee: task.assignee,
      confidence: processingConfidence,
      approved: false,
      completed: false,
      sourceTranscriptId: transcriptId,
    })),
    ...events.map((event) => ({
      type: "event" as const,
      title: event.title,
      description: event.description,
      category: "Business" as const,
      priority: "medium" as const,
      dueDate: event.date,
      assignee: undefined,
      confidence: processingConfidence,
      approved: false,
      completed: false,
      sourceTranscriptId: transcriptId,
    })),
    ...ideas.map((idea) => ({
      type: "idea" as const,
      title: idea.title,
      description: idea.description,
      category: "Projects" as const,
      priority: "medium" as const,
      dueDate: undefined,
      assignee: undefined,
      confidence: processingConfidence,
      approved: false,
      completed: false,
      sourceTranscriptId: transcriptId,
    })),
    ...validContacts.map((contact) => ({
      type: "contact" as const,
      title: contact.name,
      description: `${contact.role || ""} ${
        contact.company ? `at ${contact.company}` : ""
      } ${contact.email || ""} ${contact.phone || ""}`
        .replace(/\s+/g, " ")
        .trim(),
      category: "Business" as const,
      priority: "low" as const,
      dueDate: undefined,
      assignee: undefined,
      confidence: processingConfidence,
      approved: false,
      completed: false,
      sourceTranscriptId: transcriptId,
    })),
  ];

  if (normalizedItems.length > 0) {
    addExtractedItems(normalizedItems);
  }

  return {
    transcriptId,
    totalItems,
    counts: {
      tasks: tasks.length,
      events: events.length,
      ideas: ideas.length,
      contacts: validContacts.length,
    },
  };
};
