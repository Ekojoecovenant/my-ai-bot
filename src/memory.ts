export function buildMemoryConfig(msg: any, isGroup: boolean, from: string) {
  const senderJid = msg.key.participant || from;
  const senderName = msg.pushName || senderJid.split('@')[0] || 'Someone';
  const threadId = isGroup ? from : senderJid;

  return { senderName, threadId };
}