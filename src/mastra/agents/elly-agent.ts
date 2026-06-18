import { Agent } from '@mastra/core/agent';
import { Memory } from '@mastra/memory';
import { ellySystemInstructions } from '../instructions';

export const ellyAgent = new Agent({
  id: 'elly-agent',
  name: 'Elly',

  instructions: ellySystemInstructions,
  model: 'groq/llama-3.3-70b-versatile',
  // model: 'deepseek/deepseek-'
  // model: 'opencode/deepseek-v4-flash-free',
  memory: new Memory(),
});