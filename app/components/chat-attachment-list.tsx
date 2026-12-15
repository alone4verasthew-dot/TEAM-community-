"use client";

import { useSignedChatUrls } from "@/app/components/use-signed-chat-urls";

export type ChatAttachment = {
  path: string;
  name: string;
  type: string;
  size: number;
};

export default function ChatAttachmentList({ attachments }: { attachments?: ChatAttachment[] | null }) {
  const urls = useSignedChatUrls((attachments ?? []).map((item) => ({
    key: item.path,
    path: item.path,
  })));

  if (!attachments?.length) return null;
  return (
    <div className="chat-attachments">
      {attachments.map((attachment) => {
        const url = urls[attachment.path];
        const image = attachment.type.startsWith("image/");
        const video = attachment.type.startsWith("video/");
        return (
          <div className="chat-attachment" key={attachment.path}>
            {url && image ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={attachment.name} loading="lazy" /></a> : null}
            {url && video ? <video controls preload="metadata" src={url} aria-label={attachment.name} /> : null}
            {url && !image && !video ? <a href={url} target="_blank" rel="noreferrer" className="chat-attachment-file">↧ {attachment.name}</a> : null}
            {!url ? <span className="chat-attachment-file">📎 {attachment.name} · loading…</span> : null}
          </div>
        );
      })}
    </div>
  );
}
