"""Deterministic fake AI data for the framework milestone.

Contract follows《设计说明书》V1.0:
- one question has category/difficulty/topic/key_points/followups
- report has five weighted dimensions, highlights/weaknesses/suggestions/qa/coverage

When a real model is connected, replace these functions with an adapter that
keeps the same return shape; HTTP and frontend layers stay unchanged.
"""

from copy import deepcopy
from datetime import datetime, timezone

POSTS = [
    {
        "id": "backend",
        "name": "后端开发工程师",
        "desc": "负责 API、数据模型与服务稳定性，关注性能和可维护性。",
        "level": "中级",
        "duration_min": 20,
        "question_count": 3,
        "tags": ["Python", "FastAPI", "MySQL"],
    },
    {
        "id": "frontend",
        "name": "前端开发工程师",
        "desc": "负责 Vue 应用、工程化与用户体验，关注性能和可观测性。",
        "level": "中级",
        "duration_min": 20,
        "question_count": 3,
        "tags": ["Vue 3", "TypeScript", "工程化"],
    },
    {
        "id": "data",
        "name": "数据分析师",
        "desc": "负责指标体系、SQL 分析与实验评估，关注结论的可信度。",
        "level": "初级",
        "duration_min": 15,
        "question_count": 3,
        "tags": ["SQL", "Python", "A/B 实验"],
    },
]

QUESTION_BANK = {
    "backend": [
        {
            "id": "backend-q1",
            "category": "项目经验",
            "difficulty": 2,
            "topic": "性能优化",
            "question": "请介绍一次你负责的后端性能优化，说明瓶颈定位过程和最终收益。",
            "key_points": ["监控或慢查询定位", "索引/SQL 改写", "P95 等量化收益"],
            "followups": ["为什么选择这个优化点？", "如何验证没有引入回归？"],
            "reference_answer": "从监控发现慢接口，结合慢查询日志定位缺失索引，补充组合索引并改写分页，最后用压测和 P95 验证收益。",
        },
        {
            "id": "backend-q2",
            "category": "问题排查",
            "difficulty": 2,
            "topic": "稳定性",
            "question": "如果接口偶发超时，你会如何从日志、链路和数据库三个层面排查？",
            "key_points": ["错误率与超时分布", "trace id 串联链路", "连接池/慢查询"],
            "followups": ["如何区分网络超时和业务超时？", "告警阈值怎么定？"],
            "reference_answer": "先看错误率和超时分布，再用 trace id 串日志与链路，最后检查数据库慢查询、锁等待和连接池。",
        },
        {
            "id": "backend-q3",
            "category": "系统设计",
            "difficulty": 3,
            "topic": "系统设计",
            "question": "设计一个面试预约接口，说明数据表、幂等和并发冲突的处理。",
            "key_points": ["预约表与唯一键", "幂等 token", "乐观锁/冲突重试"],
            "followups": ["如何处理同一时段重复预约？", "失败重试如何保证幂等？"],
            "reference_answer": "用候选人+时段唯一键防重，客户端带幂等 token，冲突时乐观锁重试并返回明确状态。",
        },
    ],
    "frontend": [
        {
            "id": "frontend-q1",
            "category": "项目经验",
            "difficulty": 2,
            "topic": "性能优化",
            "question": "介绍一次你优化前端首屏性能的经历，量化优化前后的指标。",
            "key_points": ["首屏指标", "资源拆分/懒加载", "量化前后对比"],
            "followups": ["为什么先做这个优化？", "如何避免优化后回归？"],
            "reference_answer": "通过构建分析定位大包，路由懒加载和图片压缩后，LCP 从 3.2s 降到 1.8s。",
        },
        {
            "id": "frontend-q2",
            "category": "框架理解",
            "difficulty": 2,
            "topic": "Vue 3",
            "question": "Vue 3 中 ref 和 reactive 的使用边界是什么？请结合项目举例。",
            "key_points": ["ref 适合基础类型", "reactive 适合对象", "解构丢失响应式"],
            "followups": ["toRefs 解决什么问题？", "为什么模板里 ref 自动解包？"],
            "reference_answer": "基础类型和需要整体替换的状态用 ref，对象集合用 reactive；解构时用 toRefs 保持响应式。",
        },
        {
            "id": "frontend-q3",
            "category": "稳定性",
            "difficulty": 3,
            "topic": "可观测性",
            "question": "如果线上页面偶发白屏，你会如何设计排查和兜底方案？",
            "key_points": ["错误监控", "资源加载失败", "降级/兜底页"],
            "followups": ["如何复现偶发问题？", "兜底页如何避免二次白屏？"],
            "reference_answer": "接入错误监控与资源失败上报，保留路由级错误边界，兜底页使用最小依赖静态 HTML。",
        },
    ],
    "data": [
        {
            "id": "data-q1",
            "category": "指标体系",
            "difficulty": 1,
            "topic": "指标体系",
            "question": "请说明你如何为一个新业务定义核心指标体系。",
            "key_points": ["业务目标", "北极星指标", "过程指标"],
            "followups": ["如何避免指标堆砌？", "指标口径如何对齐？"],
            "reference_answer": "从业务目标拆北极星指标，再补过程指标和护栏指标，统一口径并定期复盘。",
        },
        {
            "id": "data-q2",
            "category": "SQL 分析",
            "difficulty": 2,
            "topic": "SQL 优化",
            "question": "SQL 中遇到慢查询，你会如何定位并优化？",
            "key_points": ["执行计划", "索引命中", "数据量与回表"],
            "followups": ["什么时候索引会失效？", "如何验证优化有效？"],
            "reference_answer": "先看执行计划和扫描行数，再检查索引与回表，最后用压测和耗时对比验证。",
        },
        {
            "id": "data-q3",
            "category": "实验评估",
            "difficulty": 2,
            "topic": "A/B 实验",
            "question": "如何判断一次 A/B 实验的结果是否可信？",
            "key_points": ["样本量与功效", "显著性", "分流与 novelty 效应"],
            "followups": ["p 值显著就一定可信吗？", "如何检查分流偏差？"],
            "reference_answer": "先确认样本量和分流无偏，再看显著性和置信区间，并排除新奇效应与多重比较。",
        },
    ],
}

DIMENSIONS = [
    {"key": "tech", "name": "技术正确性", "weight": 0.30, "score": 82},
    {"key": "depth", "name": "知识深度", "weight": 0.25, "score": 75},
    {"key": "logic", "name": "逻辑严谨", "weight": 0.20, "score": 80},
    {"key": "comm", "name": "沟通表达", "weight": 0.15, "score": 72},
    {"key": "match", "name": "岗位匹配", "weight": 0.10, "score": 83},
]

REVIEW_COMMENTS = [
    "回答覆盖了背景、动作和结果，建议补充失败尝试与复盘。",
    "排查思路清楚，若能给出日志字段和指标阈值会更有说服力。",
    "方案考虑到了幂等和并发，数据表细节还可以继续展开。",
]


def list_posts() -> list[dict]:
    """Return a defensive copy so callers cannot mutate the fixture."""
    return deepcopy(POSTS)


def get_post(post_id: str) -> dict | None:
    for post in POSTS:
        if post["id"] == post_id:
            return deepcopy(post)
    return None


def get_questions(post_id: str) -> list[dict]:
    return deepcopy(QUESTION_BANK.get(post_id, []))


def public_question(question: dict, index: int) -> dict:
    return {
        "id": question["id"],
        "index": index + 1,
        "category": question["category"],
        "difficulty": question["difficulty"],
        "topic": question["topic"],
        "question": question["question"],
    }


def build_report(session: dict) -> dict:
    """Build the fixed V1.0 report shape from recorded answers."""
    total_score = round(
        sum(item["weight"] * item["score"] for item in DIMENSIONS) + 1e-9, 1
    )
    qa = []
    for index, item in enumerate(session["answers"]):
        qa.append(
            {
                "question_id": item["question"]["id"],
                "question": item["question"]["question"],
                "answer": item["content"],
                "score": [82, 75, 80][index] if index < 3 else 75,
                "comment": REVIEW_COMMENTS[index] if index < 3 else "回答已记录。",
            }
        )

    topics = []
    for question in session["questions"]:
        if question["topic"] not in topics:
            topics.append(question["topic"])
    coverage = [
        {"topic": topic, "hit": 2, "miss": 1} for topic in topics
    ]

    return {
        "session_id": session["id"],
        "post_id": session["post"]["id"],
        "post_name": session["post"]["name"],
        "total_score": total_score,
        "dimensions": deepcopy(DIMENSIONS),
        "highlights": [
            "能主动说明设计取舍和量化收益。",
            "排查问题时会有意识地分层定位。",
        ],
        "weaknesses": [
            "关键结论前缺少一句话总结。",
            "对失败方案和边界条件的复盘偏少。",
        ],
        "suggestions": [
            {
                "point": "项目介绍结构",
                "action": "用 STAR 结构重写一段 2 分钟项目介绍。",
                "resource": "知识库：结构化表达",
            },
            {
                "point": "性能收益量化",
                "action": "固定基线、样本和统计口径，补充 3 个案例。",
                "resource": "知识库：性能优化",
            },
            {
                "point": "系统设计",
                "action": "补充一次容量估算与并发冲突练习。",
                "resource": "知识库：系统设计",
            },
        ],
        "qa": qa,
        "coverage": coverage,
        "generated_by": "fake-ai-v1",
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
