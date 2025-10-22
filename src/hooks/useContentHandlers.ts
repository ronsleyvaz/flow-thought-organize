import { useToast } from "@/hooks/use-toast";
import { extractItemsFromText, transcribeAudio } from "@/services/openaiService";
import { persistExtractionResults, ExtractionSourceType } from "@/utils/extractionPipeline";

const ensureApiKey = (apiKey: string, onMissing: () => void) => {
  if (!apiKey || apiKey.trim().length === 0) {
    onMissing();
    throw new Error("OpenAI API key is required. Configure it in Settings.");
  }
};

export const useContentHandlers = (
  addProcessedTranscript: (metadata: any) => string,
  addExtractedItems: (items: any[]) => void,
  apiKey: string
) => {
  const { toast } = useToast();

  const handleMissingApiKey = () => {
    toast({
      title: "OpenAI API Key Required",
      description: "Please add your OpenAI API key in Settings before processing content.",
      variant: "destructive",
    });
  };

  const processExtractedText = async (
    text: string,
    fileName: string,
    sourceType: ExtractionSourceType
  ) => {
    ensureApiKey(apiKey, handleMissingApiKey);

    const trimmed = text?.trim();
    if (!trimmed) {
      toast({
        title: "No content provided",
        description: "Add some transcript text so we can extract actionable items.",
      });
      return 0;
    }

    try {
      const extractedData = await extractItemsFromText(trimmed, apiKey);
      const result = persistExtractionResults({
        extractedData,
        fileName,
        sourceType,
        addProcessedTranscript,
        addExtractedItems,
      });

      if (result.totalItems > 0) {
        toast({
          title: "Extraction complete",
          description: `Identified ${result.totalItems} actionable item${
            result.totalItems === 1 ? "" : "s"
          } from the transcript.`,
        });
      } else {
        toast({
          title: "No actionable items found",
          description: "Try providing more detailed context or double-check the transcript.",
        });
      }

      return result.totalItems;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to extract items from text.";
      toast({
        title: "Processing failed",
        description: message,
        variant: "destructive",
      });
      throw error;
    }
  };

  const handleTextProcessed = async (text: string, fileName: string) => {
    try {
      return await processExtractedText(text, fileName, "text");
    } catch (error) {
      console.error("Error processing direct text input:", error);
      throw error;
    }
  };

  const handleFileProcessed = async (text: string, fileName: string) => {
    try {
      return await processExtractedText(text, fileName, "text");
    } catch (error) {
      console.error("Error processing uploaded text file:", error);
      throw error;
    }
  };

  const handleAudioProcessed = async (audioFile: File, fileName: string) => {
    ensureApiKey(apiKey, handleMissingApiKey);

    try {
      const transcription = await transcribeAudio(audioFile, apiKey);

      if (!transcription || transcription.trim().length === 0) {
        toast({
          title: "No speech detected",
          description: "We couldn't detect any speech in the audio. Try a different recording.",
          variant: "destructive",
        });
        return 0;
      }

      toast({
        title: "Audio transcribed",
        description: "Extracting actionable items from the transcript...",
      });

      return await processExtractedText(transcription, fileName, "audio-file");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to process audio file.";
      toast({
        title: "Audio processing failed",
        description: message,
        variant: "destructive",
      });
      console.error("Error processing audio upload:", error);
      throw error;
    }
  };

  const handleRecordingProcessed = async (audioBlob: Blob, fileName: string) => {
    ensureApiKey(apiKey, handleMissingApiKey);

    try {
      const audioFile = new File([audioBlob], fileName, {
        type: audioBlob.type || "audio/webm",
      });

      const transcription = await transcribeAudio(audioFile, apiKey);

      if (!transcription || transcription.trim().length === 0) {
        toast({
          title: "No speech detected",
          description: "We couldn't hear anything in that recording. Try again with clearer audio.",
          variant: "destructive",
        });
        return "";
      }

      toast({
        title: "Recording transcribed",
        description: "Review the transcript, make edits, then run extraction.",
      });

      return transcription;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to transcribe recording.";
      toast({
        title: "Recording transcription failed",
        description: message,
        variant: "destructive",
      });
      console.error("Error processing live recording:", error);
      throw error;
    }
  };

  const handleTranscribedTextProcessed = async (text: string, fileName: string) => {
    try {
      return await processExtractedText(text, fileName, "live-recording");
    } catch (error) {
      console.error("Error processing edited transcript:", error);
      throw error;
    }
  };

  return {
    handleTextProcessed,
    handleFileProcessed,
    handleAudioProcessed,
    handleRecordingProcessed,
    handleTranscribedTextProcessed,
  };
};
