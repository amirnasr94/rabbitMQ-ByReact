import clsx from "clsx";
import { useRef, useState, useTransition, type ChangeEvent } from "react";
import { statusColor } from "./constants";
import type { MessageStatus } from "./types/message";
import { sendMessage } from "./api/messageApi";

export default function App() {
  const [isPending, startTransition] = useTransition();
  const [messages, setMessases] = useState<
    Map<
      string,
      {
        recipient: string;
        subject: string;
        body: string;
        status: MessageStatus;
        createdAt: string;
      }
    >
  >(new Map());
  const [selectedMessage, setSelectedMessage] = useState<Set<string>>(
    new Set(),
  );

  const refAbortController = useRef<Map<string, AbortController>>(new Map());

  function handleAddMessages(event: ChangeEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = crypto.randomUUID();
    const recipient = event.currentTarget.recipient.value;
    const subject = event.currentTarget.subject.value;
    const body = event.currentTarget.message.value;

    setMessases((prevState) =>
      new Map(prevState).set(id, {
        recipient,
        subject,
        body,
        status: "pending",
        createdAt: new Date().toISOString(),
      }),
    );
    event.currentTarget.reset();
  }

  function handleSelectedMessage(messageId: string) {
    if (!messageId || typeof messageId !== "string") return;
    if (selectedMessage.has(messageId)) {
      setSelectedMessage((prevState) => {
        const newSet = new Set(prevState);
        newSet.delete(messageId);
        return newSet;
      });
    } else setSelectedMessage((prevState) => new Set(prevState).add(messageId));
  }

  function updateMessageStatus(messageId: string, status: MessageStatus) {
    setMessases((prevState) => {
      const newMap = new Map(prevState);
      const message = newMap.get(messageId);

      if (!message) return prevState;

      newMap.set(messageId, {
        ...message,
        status,
      });

      return newMap;
    });
  }

  function abort(messageId: string) {
    if (!messageId || typeof messageId !== "string") return;
    refAbortController.current.get(messageId)?.abort();
  }

  function handleSendMessage(messageId: string) {
    if (messages.get(messageId)?.status === "delivered") return;
    refAbortController.current.set(messageId, new AbortController());
    updateMessageStatus(messageId, "sending");
    startTransition(async () => {
      try {
        await sendMessage(
          messageId,
          refAbortController.current.get(messageId)?.signal as AbortSignal,
        );
        updateMessageStatus(messageId, "delivered");
      } catch (error: DOMException | unknown) {
        if (error instanceof DOMException) {
          if (error.message.includes("aborted")) {
            updateMessageStatus(messageId, "pending");
            return;
          }
        }
        updateMessageStatus(messageId, "failed");
      }
    });
  }

  function tryAgain(messageId: string) {
    handleSendMessage(messageId);
  }

  function sendBulkMessages() {
    selectedMessage.forEach((messageId) => {
      handleSendMessage(messageId);
    });
  }

  const arrayMessages = Array.from(messages, ([id, message]) => ({
    id,
    ...message,
  }));

  const allMessages_are_delivered = arrayMessages.every(
    (item) => item.status === "delivered",
  );

  return (
    <section className="w-8/12 mx-auto flex flex-col items-center justify-center gap-5 ">
      <div className="border w-full border-gray-200 p-4 rounded-xl">
        <form onSubmit={handleAddMessages} className="space-y-2">
          <div className="flex flex-col gap-1">
            <label className="text-sm text-gray-400">Recipient</label>
            <input
              className="border border-gray-200 rounded-md h-10 px-3"
              type="email"
              placeholder="enter recipient's email ..."
              autoFocus
              name="recipient"
              required
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm text-gray-400">Subject</label>
            <input
              className="border border-gray-200 rounded-md h-10 px-3"
              placeholder="enter subject..."
              name="subject"
              required
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="message" className="text-sm text-gray-400">
              Message
            </label>
            <textarea
              id="message"
              placeholder="wirte your message..."
              className="border border-gray-200 rounded-md resize-none p-3"
              rows={7}
              name="message"
              required
            />
          </div>
          <button
            type="submit"
            className="border rounded-lg py-2 bg-blue-800 text-white w-full"
          >
            Submit
          </button>
        </form>
      </div>
      <div className="space-y-4 w-full">
        {arrayMessages.map((message) => (
          <div
            key={message.id}
            className="border border-gray-100 p-4 rounded-lg w-full"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  className="cursor-pointer"
                  checked={selectedMessage.has(message.id)}
                  onClick={() => handleSelectedMessage(message.id)}
                  disabled={message.status === "delivered"}
                />
                <div className="flex flex-col gap-1">
                  <span>Subject: {message.subject}</span>
                  <span>To: {message.recipient}</span>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  {message.status === "sending" && (
                    <button
                      className="rounded-lg p-2 bg-red-600 text-white"
                      onClick={() => abort(message.id)}
                    >
                      cancel
                    </button>
                  )}
                  {message.status === "failed" && (
                    <button
                      className="rounded-lg p-2 bg-neutral-500 text-white"
                      onClick={() => tryAgain(message.id)}
                    >
                      retry
                    </button>
                  )}
                  <span
                    className={clsx(
                      "p-2 rounded-lg max-w-max ml-auto",
                      statusColor[message.status as MessageStatus],
                    )}
                  >
                    {message.status}
                  </span>
                </div>
                <span className="text-sm text-gray-400">
                  created at:{" "}
                  {Intl.DateTimeFormat("en-US").format(
                    new Date(message.createdAt),
                  )}
                </span>
              </div>
            </div>
            <div className="w-full h-0.5 bg-gray-100 my-2" />
            <div>{message.body}</div>
          </div>
        ))}
        {messages.size > 0 && (
          <button
            className={clsx(
              "w-full py-2 bg-blue-800 text-white rounded-lg",
              allMessages_are_delivered && "bg-gray-700/20 cursor-not-allowed",
            )}
            onClick={sendBulkMessages}
            disabled={allMessages_are_delivered}
          >
            {isPending ? "sending, please wait..." : "send messages"}
          </button>
        )}
      </div>
    </section>
  );
}
