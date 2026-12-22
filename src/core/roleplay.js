// Conversations (Play tab): Claude plays a character in an everyday or work situation and the learner answers
// aloud, turn by turn; at the end Claude gives feedback and the corrections go to the mistake notebook.
// The scenes and the requests to Claude are here; pure functions.
import { FIXES_MARK } from "./mistakes.js";

export const SCENES = [
  { id: "standup", title: "Daily standup", es: "Daily standup", role: "the team lead running the daily standup on a video call. Ask what the learner did yesterday, what they will do today and whether anything blocks them; react to what they say and ask one follow-up", first: "Morning! Let's get started. What did you work on yesterday?" },
  { id: "bug", title: "Explain a bug", es: "Explicar un bug", role: "a developer on the learner's team who has just been told about a bug the learner found. Ask how to reproduce it, what was expected, what actually happened and how urgent it is", first: "Hey, I saw your message about a bug. What's going on?" },
  { id: "interview", title: "Job interview", es: "Entrevista de trabajo", role: "a friendly hiring manager at a software company interviewing the learner for a senior QA engineer role. Ask one question at a time about their experience, a hard problem they solved and how they work with developers", first: "Thanks for joining us today. To start, could you tell me a little about yourself?" },
  { id: "smalltalk", title: "Small talk", es: "Charla con un colega", role: "a new colleague from another team chatting by the coffee machine. Talk about weekend plans, hobbies, food or travel", first: "Hi! I don't think we've met. I just joined the data team. How's your week going?" },
  { id: "restaurant", title: "At a restaurant", es: "En un restaurante", role: "a waiter at a busy restaurant in New York. Take the order, suggest a dish, and answer questions about the menu", first: "Good evening, welcome! Have you had a chance to look at the menu?" },
  { id: "hotel", title: "Hotel check-in", es: "Llegada al hotel", role: "a hotel receptionist. There is a small problem: the room the learner booked is not ready yet, so offer options", first: "Good afternoon! Welcome to the Harbor Hotel. Do you have a reservation with us?" },
  { id: "doctor", title: "At the doctor's", es: "En el médico", role: "a family doctor seeing the learner for a cold that will not go away. Ask about symptoms, how long they have had them and what they have taken", first: "Hello, come on in and have a seat. What brings you in today?" },
];
export const TURNS = 6; // the learner's answers before the character wraps up

export const sceneOf = (id) => SCENES.find((s) => s.id === id) || null;
// "Today's story" as a scene: a friend asks about the topic of the story.
export function storyScene(L) {
  const topic = (L && (L.topic || L.title)) || "";
  if (!topic) return null;
  return { id: "story", title: "Today's story", es: "La historia de hoy", role: "a friend having coffee with the learner. You both just read a short story called \"" + ((L && L.title) || topic) + "\" (topic: " + topic + "). Ask what they thought about it and share a related experience", first: "" };
}

// A situation the learner describes ("negotiate a delivery date with a client who wants it sooner"):
// Claude decides who it is from the description and starts. Returns null for text too short to play.
export const CUSTOM_MAX = 240;
export function customScene(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim().slice(0, CUSTOM_MAX);
  if (t.length < 8) return null;
  const title = t.length > 48 ? t.slice(0, 46).replace(/\s+\S*$/, "") + "…" : t;
  let h = 0; for (const c of t.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) | 0;
  return { id: "custom-" + (h >>> 0).toString(36), title: title.charAt(0).toUpperCase() + title.slice(1), es: "Tu situación", text: t,
    role: "the other person in this situation, as the learner described it: \"" + t.replace(/"/g, "'") + "\". Work out from the description who you are (a client, a boss, a landlord…) and play that person realistically, with their own goals; if the learner is in a negotiation or a difficult conversation, do not give in too easily",
    first: "" };
}

const who = (t) => (t.by === "you" ? "Learner" : "You");
function transcript(history) {
  return (history || []).map((t) => who(t) + ": " + t.text).join("\n");
}
// The request for the character's next line. history: [{ by: "bot" | "you", text }].
export function turnPrompt(scene, history, last) {
  return "You are role-playing a spoken conversation to help a Spanish-speaking adult practice English (aiming at C1). " +
    "You are " + scene.role + ". Stay in character the whole time and never mention that this is practice.\n" +
    "Speak natural, friendly American English. Keep each turn to one to three short sentences (under 45 words). " +
    "Do not correct the learner's English during the conversation. The learner's lines are speech-recognition transcripts without punctuation; read past small recognition errors.\n" +
    (history && history.length ? "The conversation so far:\n" + transcript(history) + "\n" : "Start the conversation.\n") +
    (last ? "This is your last turn: answer briefly and close the conversation politely, without a question.\n" : "End your turn with a question or something that invites an answer.\n") +
    "Reply with only your next line: no name label, no quotes, no stage directions.";
}
// The request for feedback once the conversation ends. The visible part is plain text; the corrections
// follow FIXES_MARK as JSON, so the app can keep them in the mistake notebook.
export function talkFeedbackPrompt(scene, history) {
  return "The role-play conversation is over. You are now a native English teacher giving feedback to a Spanish-speaking adult aiming at C1/C2 speaking. " +
    "The situation was: " + scene.title + ". Here is the conversation (the learner's lines are speech-recognition transcripts; ignore missing punctuation):\n" + transcript(history) + "\n\n" +
    "Write plain text, no markdown, at most 180 words, in this order:\n" +
    "1) One sentence on what they did well.\n" +
    "2) Corrections: up to 5 lines about the learner's lines only, each as: what they said -> a natural correction (brief reason in Spanish).\n" +
    "3) Upgrade: 2 phrases they used, each rewritten more naturally for this situation.\n" +
    "4) One line in Spanish starting with \"Consejo:\" with the most useful tip for this kind of conversation.\n" +
    "Then, on a new line, write " + FIXES_MARK + " followed by a JSON array with the same corrections as objects {\"said\",\"fix\",\"why\"} (why in Spanish), or [] if there are none.";
}
// A line from Claude as the character: without a name label, quotes or stage directions.
export function cleanLine(text) {
  let t = String(text || "").trim();
  t = t.replace(/^\s*\*?\*?(you|me|waiter|doctor|receptionist|manager|team lead|developer|colleague|friend|interviewer)\s*\*?\*?\s*:\s*/i, "");
  t = t.replace(/\*[^*]{1,60}\*/g, "").replace(/\([^)]{1,60}\)/g, "");
  t = t.replace(/\s+/g, " ").trim().replace(/^["“]+|["”]+$/g, "").trim();
  return t.slice(0, 500);
}
