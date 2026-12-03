const AI_UNAVAILABLE_MESSAGE =
  'AI features are temporarily unavailable. Please use Live Support to contact the Prio Bangla team.';

type GroundedResult = {
  text: string;
  groundingChunks: never[];
};

/**
 * Browser-side Gemini access is intentionally disabled. AI features must use an
 * authenticated server-side proxy before they can be enabled again.
 */
export const sendChatMessage = async (
  _message: string,
  _history: { role: string; parts: { text: string }[] }[],
  _useThinking = false,
): Promise<string> => AI_UNAVAILABLE_MESSAGE;

export const searchForContent = async (_query: string): Promise<GroundedResult> => ({
  text: AI_UNAVAILABLE_MESSAGE,
  groundingChunks: [],
});

export const findPlaces = async (
  _query: string,
  _userLocation?: { lat: number; lng: number },
): Promise<GroundedResult> => ({
  text: AI_UNAVAILABLE_MESSAGE,
  groundingChunks: [],
});

export const getFastSummary = async (text: string): Promise<string> =>
  text.length > 50 ? `${text.substring(0, 50)}...` : text;

export const generateSponsorshipStrategy = async (_sponsorName: string): Promise<string> =>
  AI_UNAVAILABLE_MESSAGE;
