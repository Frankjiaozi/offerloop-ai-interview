import * as Dialog from "@radix-ui/react-dialog";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface FinishInterviewDialogProps {
  open: boolean;
  finishing: boolean;
  sending: boolean;
  startingRecording: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function FinishInterviewDialog({
  open,
  finishing,
  sending,
  startingRecording,
  onOpenChange,
  onConfirm,
}: FinishInterviewDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm" />
        <Dialog.Content
          className="panel fixed left-1/2 top-1/2 z-50 w-[calc(100%-32px)] max-w-md -translate-x-1/2 -translate-y-1/2 bg-[var(--surface)] p-6 shadow-2xl focus:outline-none"
          aria-describedby="finish-dialog-description"
        >
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--signal-soft)] text-[var(--signal)]">
            <CheckCircle2 size={20} />
          </div>
          <Dialog.Title className="mt-4 font-display text-2xl font-bold">
            结束这次面试？
          </Dialog.Title>
          <Dialog.Description
            id="finish-dialog-description"
            className="mt-2 text-sm leading-6 text-[var(--muted)]"
          >
            结束后不能继续回答，但会保存当前对话并生成能力报告。
          </Dialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <Dialog.Close asChild>
              <Button variant="secondary" disabled={finishing}>
                继续作答
              </Button>
            </Dialog.Close>
            <Button
              onClick={onConfirm}
              disabled={finishing || sending || startingRecording}
            >
              {finishing && <span className="spinner" />}
              {finishing ? "正在分析" : "确认生成报告"}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
