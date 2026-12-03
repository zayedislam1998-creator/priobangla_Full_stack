import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = file => readFile(path.join(root, file), 'utf8');

test('AI, calling and unused compatibility paths are explicit and cannot fake success', async () => {
  const [chatbot, gemini, contact, dashboard, callModal, communication, gallery, operations] = await Promise.all([
    read('components/AIChatbot.tsx'),
    read('services/geminiService.ts'),
    read('components/ContactPage.tsx'),
    read('components/UserDashboard.tsx'),
    read('components/VideoCallModal.tsx'),
    read('services/communicationService.ts'),
    read('services/galleryService.ts'),
    read('services/operationRepository.ts'),
  ]);

  assert.match(chatbot, /AI chat and live chat are not available/);
  assert.doesNotMatch(chatbot, /sendChatMessage|An admin will respond shortly|You are now connected/);
  assert.match(gemini, /AI_UNAVAILABLE_MESSAGE/);
  assert.match(contact, /AI Nearby Search is unavailable/);
  assert.match(dashboard, /Calls unavailable/);
  assert.match(dashboard, /Voice calls unavailable/);
  assert.match(callModal, /Voice and video calls are unavailable/);
  assert.doesNotMatch(communication, /localStorage|CallSession|subscribeToCalls|initiateCall|endCall/);
  assert.match(gallery, /@deprecated/);
  assert.match(operations, /@deprecated/);
  assert.doesNotMatch(operations, /MigrationRecord|listMigrations|targetType:.*migration/);
});