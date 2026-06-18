import { Agent } from '@mastra/core/agent';
import { Memory } from '@mastra/memory';
import { ellySystemInstructions } from '../instructions';

export const ellyVisionAgent = new Agent({
  id: "elly-vision-agent",
  name: "Elly (vision)",
  instructions: ellySystemInstructions,
  model: 'google/gemini-2.5-flash',
  memory: new Memory(),
})