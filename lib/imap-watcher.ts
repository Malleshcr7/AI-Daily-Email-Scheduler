import { runInboxPoll } from "@/lib/imap";

function imapConfigured(): boolean {
  return Boolean(
    process.env.IMAP_HOST && process.env.IMAP_USER && process.env.IMAP_PASS
  );
}

export async function startImapWatcher(): Promise<void> {
  if (!imapConfigured()) {
    console.warn("[watcher] IMAP not configured — auto-reply disabled");
    return;
  }

  let inboxBusy = false;
  const stopped = false;

  async function processInbox() {
    if (inboxBusy) return;
    inboxBusy = true;
    try {
      await runInboxPoll();
    } catch (e) {
      console.error("[watcher] Inbox error:", e);
    } finally {
      inboxBusy = false;
    }
  }

  const pollMinutes = Number(process.env.IMAP_POLL_MINUTES ?? "2");
  console.log(
    `[watcher] IMAP watcher started — schedule replies + inbound (backup poll every ${pollMinutes}m)`
  );

  await processInbox();

  const backupPollMs = Math.max(1, pollMinutes) * 60_000;
  const backupTimer = setInterval(() => {
    console.log("[watcher] Backup inbox poll...");
    void processInbox();
  }, backupPollMs);

  const { ImapFlow } = await import("imapflow");
  let lastExistsCount = 0;

  while (!stopped) {
    const client = new ImapFlow({
      host: process.env.IMAP_HOST!,
      port: Number(process.env.IMAP_PORT ?? "993"),
      secure: true,
      auth: {
        user: process.env.IMAP_USER!,
        pass: process.env.IMAP_PASS!,
      },
      logger: false,
    });

    try {
      await client.connect();
      const mailbox = await client.mailboxOpen("INBOX");
      lastExistsCount = mailbox.exists;

      client.on("exists", (data: { count: number }) => {
        if (data.count > lastExistsCount) {
          lastExistsCount = data.count;
          console.log("[watcher] New mail — processing...");
          void processInbox();
        }
      });

      while (!stopped && client.usable) {
        await client.idle();
        void processInbox();
      }
    } catch (e) {
      if (!stopped) {
        console.error("[watcher] IMAP idle error, retry in 3s...", e);
        await new Promise((r) => setTimeout(r, 3000));
      }
    } finally {
      clearInterval(backupTimer);
      try {
        client.removeAllListeners("exists");
        await client.logout();
      } catch {
        /* ignore */
      }
    }
  }
}

export function stopImapWatcher(): void {
  /* reserved */
}
