import type { Role } from "@/contracts/role";

export const roles: Role[] = [
  {
    id: "role-java-backend",
    slug: "java-backend",
    name: "Java 后端工程师",
    shortName: "Java 后端",
    description:
      "聚焦 Java 核心、Spring 生态、数据库、缓存与系统设计，适合后端开发与基础架构方向。",
    icon: "server",
    accent: "#146b4f",
    competencies: ["Java 基础", "Spring Boot", "MySQL", "Redis", "系统设计"],
    interviewFocus: ["并发与 JVM", "数据库与索引", "Spring 设计", "项目深挖", "故障排查"],
    recommendedMinutes: 30,
  },
  {
    id: "role-web-frontend",
    slug: "web-frontend",
    name: "Web 前端工程师",
    shortName: "Web 前端",
    description:
      "覆盖 JavaScript、浏览器原理、React、性能优化与工程化，训练前端岗位常见技术表达。",
    icon: "browser",
    accent: "#c56a2d",
    competencies: ["JavaScript", "React", "浏览器原理", "性能优化", "工程化"],
    interviewFocus: ["异步与事件循环", "React 状态管理", "浏览器渲染", "性能指标", "项目权衡"],
    recommendedMinutes: 25,
  },
  {
    id: "role-python-algorithm",
    slug: "python-algorithm",
    name: "Python 算法工程师",
    shortName: "Python 算法",
    description:
      "覆盖数据结构、算法设计、Python 工程实践与机器学习基础，强化解题思路和复杂度分析。",
    icon: "braces",
    accent: "#4c5ca8",
    competencies: ["数据结构", "算法设计", "Python", "复杂度分析", "机器学习基础"],
    interviewFocus: ["解题建模", "边界条件", "复杂度", "工程实现", "模型评估"],
    recommendedMinutes: 35,
  },
  {
    id: "role-qa-engineer",
    slug: "qa-engineer",
    name: "测试工程师",
    shortName: "质量保障",
    description:
      "聚焦测试设计、接口自动化、缺陷定位、质量度量与风险意识，适合质量保障和 DevOps 方向。",
    icon: "shield",
    accent: "#7a4b8f",
    competencies: ["测试设计", "接口测试", "自动化", "缺陷分析", "质量度量"],
    interviewFocus: ["用例设计", "接口异常", "自动化分层", "问题定位", "发布质量"],
    recommendedMinutes: 25,
  },
];
