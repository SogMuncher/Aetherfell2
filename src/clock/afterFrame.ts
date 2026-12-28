// Work put off until the frame being drawn has been handed over, so the picture never waits for it

/**
 * Runs `work` right after the browser has taken this frame's picture (once, however often it is asked for before that).
 * Inside the frame itself the picture is only shown once the frame's code ends, however early it was drawn.
 */
export function afterFrame(work: () => void): () => void {
  const { port1, port2 } = new MessageChannel();
  let asked = false;
  port1.onmessage = () => {
    asked = false;
    work();
  };
  return () => {
    if (!asked) port2.postMessage(0);
    asked = true;
  };
}
