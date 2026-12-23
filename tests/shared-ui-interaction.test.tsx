// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FinishInterviewDialog } from "@/components/interview/finish-interview-dialog";
import { PasswordInput } from "@/components/ui/password-input";

describe("共享密码输入组件", () => {
  it("禁用输入时仍允许用户隐藏已显示的密钥", () => {
    const onToggleVisibility = vi.fn();

    render(
      <PasswordInput
        value="secret"
        onChange={() => undefined}
        visible
        onToggleVisibility={onToggleVisibility}
        showLabel="显示密钥"
        hideLabel="隐藏密钥"
        ariaLabel="项目密钥"
        disabled
      />,
    );

    const input = screen.getByDisplayValue("secret");
    const toggle = screen.getByRole("button", { name: "隐藏密钥" });

    expect(input).toHaveProperty("disabled", true);
    expect(input.getAttribute("aria-label")).toBe("项目密钥");
    expect(toggle).toHaveProperty("disabled", false);

    fireEvent.click(toggle);
    expect(onToggleVisibility).toHaveBeenCalledOnce();
  });

  it("结果未知时禁止在结束面试弹窗中生成报告", () => {
    const onConfirm = vi.fn();

    render(
      <FinishInterviewDialog
        open
        finishing={false}
        sending={false}
        voiceConnecting={false}
        pendingRetry
        onOpenChange={() => undefined}
        onConfirm={onConfirm}
      />,
    );

    const confirm = screen.getByRole("button", { name: "确认生成报告" });
    expect(confirm).toHaveProperty("disabled", true);
    expect(screen.getByRole("alert").textContent).toContain(
      "请先重试提交，再结束面试",
    );
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
