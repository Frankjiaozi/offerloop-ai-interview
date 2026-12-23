import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type {
  InterviewMessage,
  InterviewSession,
} from "@/contracts/interview";
import { InterviewComposer } from "@/components/interview/interview-composer";
import { InterviewMessageList } from "@/components/interview/interview-message-list";
import { InterviewSidebar } from "@/components/interview/interview-sidebar";
import { InterviewerSpeechStream } from "@/components/interview/interviewer-speech-stream";
import type { RealtimeInterviewVoiceController } from "@/components/interview/use-realtime-interview-voice";
import { ScoreRing } from "@/components/score-ring";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { PageHeader } from "@/components/ui/page-header";
import { PasswordInput } from "@/components/ui/password-input";
import { ResultNotice } from "@/components/ui/result-notice";
import { SectionHeading } from "@/components/ui/section-heading";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { isImeComposing } from "@/lib/keyboard";
import {
  clearPendingAnswerId,
  getOrCreatePendingAnswerId,
  pendingAnswerKey,
} from "@/lib/pending-answer";
import { roles } from "@/server/seed-data/roles";

describe("前端基础展示组件", () => {
  it("分数环能够渲染整数分数和语义标签", () => {
    const html = renderToStaticMarkup(
      <ScoreRing score={86.7} label="综合能力" />,
    );
    expect(html).toContain("87");
    expect(html).toContain("综合能力");
    expect(html).toContain("aria-label");
  });

  it("四个岗位具有面向学生的稳定名称", () => {
    expect(roles).toHaveLength(4);
    expect(roles.map((role) => role.name)).toContain("Java 后端工程师");
  });

  it("中文输入法组合态不会触发发送或搜索", () => {
    expect(isImeComposing({ nativeEvent: { isComposing: true } })).toBe(true);
    expect(isImeComposing({ keyCode: 229 })).toBe(true);
    expect(isImeComposing({ nativeEvent: { isComposing: false } })).toBe(false);
  });

  it("失败重试复用同一回答幂等键，成功后清理", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    };
    const first = getOrCreatePendingAnswerId(
      storage,
      "session-1",
      () => "id-1",
    );
    const retry = getOrCreatePendingAnswerId(
      storage,
      "session-1",
      () => "id-2",
    );

    expect(first).toBe("id-1");
    expect(retry).toBe("id-1");
    clearPendingAnswerId(storage, "session-1");
    expect(values.has(pendingAnswerKey("session-1"))).toBe(false);
  });

  it("面试消息流独立渲染回答、追问和等待状态", () => {
    const messages: InterviewMessage[] = [
      {
        id: "message-1",
        sessionId: "session-1",
        role: "candidate",
        content: "我先说明结论。",
        inputMode: "voice",
        questionId: "question-1",
        isFollowUp: false,
        sequenceNo: 2,
        clientMessageId: "client-message-1",
        createdAt: "2026-12-10T00:00:00.000Z",
      },
      {
        id: "message-2",
        sessionId: "session-1",
        role: "interviewer",
        content: "请再补充一个线上证据。",
        inputMode: null,
        questionId: "question-1",
        isFollowUp: true,
        sequenceNo: 3,
        clientMessageId: null,
        createdAt: "2026-12-10T00:00:01.000Z",
      },
    ];

    const html = renderToStaticMarkup(
      <InterviewMessageList
        messages={messages}
        sending
        plain
        pendingAnswer={{
          text: "我补充一个刚刚修改后的回答。",
          inputMode: "voice",
        }}
      />,
    );

    expect(html).toContain("语音转写");
    expect(html).toContain("追问");
    expect(html).toContain("message-row candidate plain");
    expect(html).toContain("message-row candidate pending plain");
    expect(html).toContain("我补充一个刚刚修改后的回答。");
    expect(html).toContain("正在发送");
    expect(html).toContain("已发送");
    expect(html).toContain("正在结合你的回答");
    expect(html).not.toContain('aria-label="朗读这条消息"');
  });

  it("追问回答不会把已完成题数算成新的主问题", () => {
    const session: InterviewSession = {
      id: "session-1",
      roleId: "role-java",
      roleName: "Java 后端开发",
      roleSlug: "java-backend",
      title: "Java 后端专项练习",
      mode: "practice",
      status: "in_progress",
      difficulty: "mid",
      interviewerTone: "neutral",
      questionCount: 5,
      currentQuestionIndex: 0,
      durationMinutes: 30,
      elapsedSeconds: 120,
      overallScore: null,
      startedAt: "2026-12-10T00:00:00.000+00:00",
      completedAt: null,
      pausedAt: null,
      pausedDurationMs: 0,
      currentQuestion: null,
      deadlineAt: "2026-12-10T00:30:00.000+00:00",
      messages: [],
    };
    const messages: InterviewMessage[] = [
      {
        id: "message-1",
        sessionId: session.id,
        role: "interviewer",
        content: "请介绍一次缓存一致性的处理。",
        inputMode: null,
        questionId: "question-1",
        isFollowUp: false,
        sequenceNo: 1,
        clientMessageId: null,
        createdAt: "2026-12-10T00:00:01.000+00:00",
      },
      {
        id: "message-2",
        sessionId: session.id,
        role: "candidate",
        content: "我先说明结论和方案。",
        inputMode: "text",
        questionId: "question-1",
        isFollowUp: false,
        sequenceNo: 2,
        clientMessageId: "client-message-1",
        createdAt: "2026-12-10T00:00:02.000+00:00",
      },
      {
        id: "message-3",
        sessionId: session.id,
        role: "interviewer",
        content: "请再补充失败场景。",
        inputMode: null,
        questionId: "question-1",
        isFollowUp: true,
        sequenceNo: 3,
        clientMessageId: null,
        createdAt: "2026-12-10T00:00:03.000+00:00",
      },
      {
        id: "message-4",
        sessionId: session.id,
        role: "candidate",
        content: "失败时会降级并保证重试幂等。",
        inputMode: "text",
        questionId: "question-1",
        isFollowUp: true,
        sequenceNo: 4,
        clientMessageId: "client-message-2",
        createdAt: "2026-12-10T00:00:04.000+00:00",
      },
    ];

    const html = renderToStaticMarkup(
      <InterviewSidebar
        session={session}
        messages={messages}
        progressPercent={0}
        questionNumber={1}
        elapsedSeconds={120}
        sending={false}
        finishing={false}
        voiceConnecting={false}
        onRequestFinish={() => undefined}
      />,
    );

    expect(html).toContain("已完成 0 题");
    expect(html).toContain("01 / 05");
  });

  it("面试官提问按语音节奏逐词显示，并保留完整无障碍文本", () => {
    const text = "你提到 P99 延迟升高，请展开说明排查顺序。";
    const streaming = renderToStaticMarkup(
      <InterviewerSpeechStream text={text} streaming />,
    );
    const settled = renderToStaticMarkup(
      <InterviewerSpeechStream text={text} streaming={false} />,
    );

    expect(streaming).toContain("is-streaming");
    expect(streaming).toContain("interviewer-speech-caret");
    expect(streaming).toContain(`<span class="sr-only">${text}</span>`);
    expect(streaming).toContain("--speech-token-delay:0ms");
    expect(settled).not.toContain("is-streaming");
    expect(settled).not.toContain("interviewer-speech-caret");
    expect(settled).toContain(text);
  });

  it("面试输入区提供文字发送和实时语音入口", () => {
    const voice: RealtimeInterviewVoiceController = {
      status: "disconnected",
      connected: false,
      microphoneMuted: false,
      botSpeaking: false,
      userSpeaking: false,
      submitting: false,
      interimTranscript: "",
      speechError: null,
      sessionConflict: null,
      pendingRetry: false,
      awaitingResubmit: false,
      microphones: [],
      speakers: [],
      selectedMicrophoneId: "",
      selectedSpeakerId: "",
      connect: async () => undefined,
      startAnswer: async () => undefined,
      disconnect: async () => undefined,
      replaceConflictSession: async () => undefined,
      retryFailedTurn: () => undefined,
      setMicrophone: () => undefined,
      setSpeaker: () => undefined,
      clearSpeechError: () => undefined,
      speak: () => true,
      finishAnswer: () => undefined,
      pauseInterview: () => undefined,
      resumeInterview: () => undefined,
      toggleMicrophone: () => undefined,
      getAudioLevel: () => 0,
    };
    const html = renderToStaticMarkup(
      <InterviewComposer
        input="准备发送的回答"
        sending={false}
        isComplete={false}
        timeExpired={false}
        voice={voice}
        onInputChange={() => undefined}
        onSend={() => undefined}
        onRequestFinish={() => undefined}
      />,
    );

    expect(html).toContain('aria-label="面试回答"');
    expect(html).toContain('rows="5"');
    expect(html).toContain('aria-label="开始回答"');
    expect(html).not.toContain('aria-label="开始录音"');
    expect(html).toContain('aria-label="发送回答"');
  });

  it("实时录入时仍保留可用键盘修改的回答草稿", () => {
    const voice: RealtimeInterviewVoiceController = {
      status: "connected",
      connected: true,
      microphoneMuted: false,
      botSpeaking: false,
      userSpeaking: true,
      submitting: false,
      interimTranscript: "喂喂喂。",
      speechError: null,
      sessionConflict: null,
      pendingRetry: false,
      awaitingResubmit: false,
      microphones: [],
      speakers: [],
      selectedMicrophoneId: "",
      selectedSpeakerId: "",
      connect: async () => undefined,
      startAnswer: async () => undefined,
      disconnect: async () => undefined,
      replaceConflictSession: async () => undefined,
      retryFailedTurn: () => undefined,
      setMicrophone: () => undefined,
      setSpeaker: () => undefined,
      clearSpeechError: () => undefined,
      speak: () => true,
      finishAnswer: () => undefined,
      pauseInterview: () => undefined,
      resumeInterview: () => undefined,
      toggleMicrophone: () => undefined,
      getAudioLevel: () => 0.2,
    };
    const html = renderToStaticMarkup(
      <InterviewComposer
        input="不会被语音识别覆盖的文字"
        sending={false}
        isComplete={false}
        timeExpired={false}
        voice={voice}
        onInputChange={() => undefined}
        onSend={() => undefined}
        onRequestFinish={() => undefined}
      />,
    );

    expect(html).toContain("不会被语音识别覆盖的文字");
    const textarea = html.match(
      /<textarea[^>]*aria-label="面试回答"[^>]*>/,
    )?.[0];
    expect(textarea).toBeDefined();
    expect(textarea).not.toContain("disabled");
    expect(html).toContain("可直接用键盘修改");
    expect(html).not.toContain("暂停面试");
    expect(html).not.toContain("重新回答");
    expect(html).not.toContain('aria-label="下一题"');
    expect(html).toContain("断开语音并改用文字");
    expect(html).toContain("结束面试");
  });

  it("开始回答后语音按钮只显示回答完毕，不再展示自动提交倒计时", () => {
    const voice: RealtimeInterviewVoiceController = {
      status: "connected",
      connected: true,
      microphoneMuted: false,
      botSpeaking: false,
      userSpeaking: false,
      submitting: false,
      interimTranscript: "我的回答已经说完了。",
      speechError: "语音连接异常",
      sessionConflict: null,
      pendingRetry: false,
      awaitingResubmit: false,
      microphones: [],
      speakers: [],
      selectedMicrophoneId: "",
      selectedSpeakerId: "",
      connect: async () => undefined,
      startAnswer: async () => undefined,
      disconnect: async () => undefined,
      replaceConflictSession: async () => undefined,
      retryFailedTurn: () => undefined,
      setMicrophone: () => undefined,
      setSpeaker: () => undefined,
      clearSpeechError: () => undefined,
      speak: () => true,
      finishAnswer: () => undefined,
      pauseInterview: () => undefined,
      resumeInterview: () => undefined,
      toggleMicrophone: () => undefined,
      getAudioLevel: () => 0,
    };
    const html = renderToStaticMarkup(
      <InterviewComposer
        input=""
        sending={false}
        isComplete={false}
        timeExpired={false}
        voice={voice}
        onInputChange={() => undefined}
        onSend={() => undefined}
        onRequestFinish={() => undefined}
      />,
    );

    expect(html).toContain('aria-label="回答完毕"');
    expect(html).toContain("回答完毕");
    expect(html).not.toContain("秒后自动提交");
    expect(html).not.toContain("暂停提交");
    expect(html).not.toContain('aria-label="下一题"');
    expect(html).toContain("断开语音并改用文字");
  });

  it("回答完毕进入提交阶段后按钮显示正在提交", () => {
    const voice: RealtimeInterviewVoiceController = {
      status: "connected",
      connected: true,
      microphoneMuted: true,
      botSpeaking: false,
      userSpeaking: false,
      submitting: true,
      interimTranscript: "我的回答已经说完了。",
      speechError: null,
      sessionConflict: null,
      pendingRetry: false,
      awaitingResubmit: false,
      microphones: [],
      speakers: [],
      selectedMicrophoneId: "",
      selectedSpeakerId: "",
      connect: async () => undefined,
      startAnswer: async () => undefined,
      disconnect: async () => undefined,
      replaceConflictSession: async () => undefined,
      retryFailedTurn: () => undefined,
      setMicrophone: () => undefined,
      setSpeaker: () => undefined,
      clearSpeechError: () => undefined,
      speak: () => true,
      finishAnswer: () => undefined,
      pauseInterview: () => undefined,
      resumeInterview: () => undefined,
      toggleMicrophone: () => undefined,
      getAudioLevel: () => 0,
    };
    const html = renderToStaticMarkup(
      <InterviewComposer
        input=""
        sending={false}
        isComplete={false}
        timeExpired={false}
        voice={voice}
        onInputChange={() => undefined}
        onSend={() => undefined}
        onRequestFinish={() => undefined}
      />,
    );

    expect(html).toContain('aria-label="正在提交"');
    expect(html).toContain("正在提交");
    expect(html).not.toContain("自动提交已暂停");
    expect(html).not.toContain("继续回答");
    expect(html).not.toContain('aria-label="下一题"');
  });

  it("结果未知时冻结原文，并可断线重连后重试", () => {
    const voice: RealtimeInterviewVoiceController = {
      status: "disconnected",
      connected: false,
      microphoneMuted: true,
      botSpeaking: false,
      userSpeaking: false,
      submitting: false,
      interimTranscript: "",
      speechError: "响应丢失，请重试。",
      sessionConflict: null,
      pendingRetry: true,
      awaitingResubmit: false,
      microphones: [],
      speakers: [],
      selectedMicrophoneId: "",
      selectedSpeakerId: "",
      connect: async () => undefined,
      startAnswer: async () => undefined,
      disconnect: async () => undefined,
      replaceConflictSession: async () => undefined,
      retryFailedTurn: () => undefined,
      setMicrophone: () => undefined,
      setSpeaker: () => undefined,
      clearSpeechError: () => undefined,
      speak: () => true,
      finishAnswer: () => undefined,
      pauseInterview: () => undefined,
      resumeInterview: () => undefined,
      toggleMicrophone: () => undefined,
      getAudioLevel: () => 0,
    };
    const html = renderToStaticMarkup(
      <InterviewComposer
        input="必须原样重试的回答"
        sending={false}
        isComplete={false}
        timeExpired={false}
        voice={voice}
        onInputChange={() => undefined}
        onSend={() => undefined}
        onRequestFinish={() => undefined}
      />,
    );
    const textarea = html.match(
      /<textarea[^>]*aria-label="面试回答"[^>]*>/,
    )?.[0];

    expect(html).toContain('aria-label="重新连接"');
    expect(textarea).toBeDefined();
    expect(textarea).toContain("disabled");
    expect(html).not.toContain("断开语音并改用文字");
    const finishButton = html.match(
      /<button[^>]*aria-label="结束并生成报告"[^>]*>/,
    )?.[0];
    expect(finishButton).toBeDefined();
    expect(finishButton).toContain("disabled");
    expect(html).toContain("重新连接后才能重试上一轮回答");
  });

  it("确定性校验失败后保留可编辑草稿并显示重新提交", () => {
    const voice: RealtimeInterviewVoiceController = {
      status: "connected",
      connected: true,
      microphoneMuted: true,
      botSpeaking: false,
      userSpeaking: false,
      submitting: false,
      interimTranscript: "",
      speechError: "回答参数不合法。",
      sessionConflict: null,
      pendingRetry: false,
      awaitingResubmit: true,
      microphones: [],
      speakers: [],
      selectedMicrophoneId: "",
      selectedSpeakerId: "",
      connect: async () => undefined,
      startAnswer: async () => undefined,
      disconnect: async () => undefined,
      replaceConflictSession: async () => undefined,
      retryFailedTurn: () => undefined,
      setMicrophone: () => undefined,
      setSpeaker: () => undefined,
      clearSpeechError: () => undefined,
      speak: () => true,
      finishAnswer: () => undefined,
      pauseInterview: () => undefined,
      resumeInterview: () => undefined,
      toggleMicrophone: () => undefined,
      getAudioLevel: () => 0,
    };
    const html = renderToStaticMarkup(
      <InterviewComposer
        input="可以继续修改的回答"
        sending={false}
        isComplete={false}
        timeExpired={false}
        voice={voice}
        onInputChange={() => undefined}
        onSend={() => undefined}
        onRequestFinish={() => undefined}
      />,
    );
    const textarea = html.match(
      /<textarea[^>]*aria-label="面试回答"[^>]*>/,
    )?.[0];

    expect(html).toContain('aria-label="重新提交"');
    expect(textarea).toBeDefined();
    expect(textarea).not.toContain("disabled");
    expect(html).toContain("可修改草稿后点击“重新提交”");
  });

  it("共享页头保留标题、说明和操作区域", () => {
    const html = renderToStaticMarkup(
      <PageHeader
        eyebrow="Workspace"
        title="页面标题"
        description="页面说明"
        actions={<button type="button">新建</button>}
      />,
    );

    expect(html).toContain("页面标题");
    expect(html).toContain("页面说明");
    expect(html).toContain("新建");
  });

  it("共享章节标题可以同时渲染说明和操作", () => {
    const html = renderToStaticMarkup(
      <SectionHeading
        title="章节标题"
        description="章节说明"
        action={<span>3 项</span>}
      />,
    );

    expect(html).toContain("章节标题");
    expect(html).toContain("章节说明");
    expect(html).toContain("3 项");
  });

  it("分段控件保留当前选项的无障碍状态", () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        ariaLabel="视图切换"
        value="active"
        options={[
          { value: "all", label: "全部" },
          { value: "active", label: "进行中" },
        ]}
        onChange={() => undefined}
      />,
    );

    expect(html).toContain('aria-label="视图切换"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("进行中");
  });

  it("密码输入组件在隐藏和显示状态间保留可读标签", () => {
    const hidden = renderToStaticMarkup(
      <PasswordInput
        value="secret"
        onChange={() => undefined}
        visible={false}
        onToggleVisibility={() => undefined}
        showLabel="显示密钥"
        hideLabel="隐藏密钥"
        ariaLabel="API 密钥"
      />,
    );
    const visible = renderToStaticMarkup(
      <PasswordInput
        value="secret"
        onChange={() => undefined}
        visible
        onToggleVisibility={() => undefined}
        showLabel="显示密钥"
        hideLabel="隐藏密钥"
        ariaLabel="API 密钥"
      />,
    );

    expect(hidden).toContain('type="password"');
    expect(hidden).toContain('aria-label="API 密钥"');
    expect(hidden).toContain('aria-label="显示密钥"');
    expect(visible).toContain('type="text"');
    expect(visible).toContain('aria-label="API 密钥"');
    expect(visible).toContain('aria-label="隐藏密钥"');
  });

  it("空状态组件统一渲染说明、图标和操作", () => {
    const html = renderToStaticMarkup(
      <EmptyState
        tone="warning"
        icon={<span aria-hidden="true">!</span>}
        title="暂无记录"
        description="完成一次练习后会显示在这里。"
        action={<button type="button">开始练习</button>}
      />,
    );

    expect(html).toContain("empty-state-icon warning");
    expect(html).toContain("暂无记录");
    expect(html).toContain("开始练习");
  });

  it("表单字段组件保留标签与控件的关联结构", () => {
    const html = renderToStaticMarkup(
      <FormField label="名称">
        <input defaultValue="OfferLoop" />
      </FormField>,
    );

    expect(html).toContain("<label");
    expect(html).toContain("名称");
    expect(html).toContain('value="OfferLoop"');
  });

  it("结果提示根据结果使用正确语义状态", () => {
    const success = renderToStaticMarkup(
      <ResultNotice ok title="连接成功" detail="延迟 20 ms" />,
    );
    const failure = renderToStaticMarkup(
      <ResultNotice ok={false} title="连接失败" />,
    );

    expect(success).toContain("result-notice success");
    expect(success).toContain('role="status"');
    expect(success).toContain("延迟 20 ms");
    expect(failure).toContain("result-notice danger");
    expect(failure).toContain("连接失败");
  });
});
