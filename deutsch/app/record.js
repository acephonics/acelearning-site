// The microphone.

export class MicError extends Error {}

const KINDS = ["audio/webm", "audio/mp4", "audio/ogg"];

export function recorder() {
  let media = null;
  let stream = null;
  const parts = [];
  const release = () => stream?.getTracks().forEach((t) => t.stop());
  return {
    /** Throws MicError when the microphone is refused or absent. */
    async start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const type = KINDS.find((k) => MediaRecorder.isTypeSupported(k));
        media = new MediaRecorder(stream, type ? { mimeType: type } : {});
      } catch (error) {
        release();
        throw new MicError(error.message);
      }
      parts.length = 0;
      media.ondataavailable = (e) => parts.push(e.data);
      media.start();
    },
    stop() {
      return new Promise((resolve) => {
        const finish = () => {
          release();
          resolve(new Blob(parts, { type: media?.mimeType || "audio/webm" }));
        };
        if (!media || media.state === "inactive") return finish();
        media.onstop = finish;
        media.stop();
      });
    },
  };
}
