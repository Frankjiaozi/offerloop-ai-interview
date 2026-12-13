import {
  AliyunNlsRegionSchema,
  SpeechSettingsSchema,
  UpdateSpeechSettingsSchema,
  type AliyunNlsRegion,
  type SpeechSettings,
} from "@/contracts/speech";
import { AppError } from "@/server/errors";
import {
  DEFAULT_ENV_PATH,
  envValue,
  readEnvFile,
  writeEnvValues,
} from "@/server/settings/env-file";

export interface AliyunSpeechConfig {
  regionId: AliyunNlsRegion;
  appKey: string;
  accessKeyId: string;
  accessKeySecret: string;
}

function parseRegion(value: string): AliyunNlsRegion {
  const parsed = AliyunNlsRegionSchema.safeParse(value);
  return parsed.success ? parsed.data : "cn-shanghai";
}

function appKeyHint(appKey: string) {
  if (!appKey) return "";
  if (appKey.length <= 4) return "••••";
  return `••••${appKey.slice(-4)}`;
}

export function getSpeechSettings(
  envPath = DEFAULT_ENV_PATH,
): SpeechSettings {
  const values = readEnvFile(envPath);
  const appKey = envValue(values, "ALIYUN_NLS_APP_KEY");
  const accessKeyId = envValue(values, "ALIYUN_ACCESS_KEY_ID");
  const accessKeySecret = envValue(values, "ALIYUN_ACCESS_KEY_SECRET");
  return SpeechSettingsSchema.parse({
    provider: "aliyun",
    regionId: parseRegion(
      envValue(values, "ALIYUN_NLS_REGION_ID", "cn-shanghai"),
    ),
    appKeyHint: appKeyHint(appKey),
    hasAppKey: Boolean(appKey),
    hasAccessKeyId: Boolean(accessKeyId),
    hasAccessKeySecret: Boolean(accessKeySecret),
    configured: Boolean(appKey && accessKeyId && accessKeySecret),
  });
}

export function resolveSpeechConfig(
  input?: unknown,
  envPath = DEFAULT_ENV_PATH,
): AliyunSpeechConfig | null {
  const values = readEnvFile(envPath);
  const parsed = input
    ? UpdateSpeechSettingsSchema.parse(input)
    : UpdateSpeechSettingsSchema.parse({});
  if (parsed.clearCredentials) {
    return null;
  }
  const hasInputRegion =
    typeof input === "object" &&
    input !== null &&
    "regionId" in input &&
    input.regionId !== undefined;
  const regionId = hasInputRegion
    ? parsed.regionId
    : parseRegion(
        envValue(values, "ALIYUN_NLS_REGION_ID", "cn-shanghai"),
      );
  const config = {
    regionId,
    appKey: parsed.appKey || envValue(values, "ALIYUN_NLS_APP_KEY"),
    accessKeyId:
      parsed.accessKeyId || envValue(values, "ALIYUN_ACCESS_KEY_ID"),
    accessKeySecret:
      parsed.accessKeySecret ||
      envValue(values, "ALIYUN_ACCESS_KEY_SECRET"),
  };
  return config.appKey &&
    config.accessKeyId &&
    config.accessKeySecret
    ? config
    : null;
}

export function requireSpeechConfig(
  envPath = DEFAULT_ENV_PATH,
): AliyunSpeechConfig {
  const config = resolveSpeechConfig(undefined, envPath);
  if (!config) {
    throw new AppError(
      "SPEECH_NOT_CONFIGURED",
      "阿里云语音识别尚未配置，请先在设置页填写 AppKey 和 AccessKey。",
      503,
    );
  }
  return config;
}

export function saveSpeechSettings(
  input: unknown,
  envPath = DEFAULT_ENV_PATH,
) {
  const parsed = UpdateSpeechSettingsSchema.parse(input);
  const existing = resolveSpeechConfig(undefined, envPath);
  if (parsed.clearCredentials) {
    writeEnvValues(envPath, {
      ALIYUN_NLS_APP_KEY: "",
      ALIYUN_ACCESS_KEY_ID: "",
      ALIYUN_ACCESS_KEY_SECRET: "",
      ALIYUN_NLS_REGION_ID: parsed.regionId,
    });
    return getSpeechSettings(envPath);
  }

  const config = {
    regionId: parsed.regionId,
    appKey: parsed.appKey || existing?.appKey || "",
    accessKeyId: parsed.accessKeyId || existing?.accessKeyId || "",
    accessKeySecret:
      parsed.accessKeySecret || existing?.accessKeySecret || "",
  };
  if (
    !config.appKey ||
    !config.accessKeyId ||
    !config.accessKeySecret
  ) {
    throw new AppError(
      "SPEECH_CONFIG_INCOMPLETE",
      "请完整填写项目 AppKey、AccessKey ID 和 AccessKey Secret。",
      422,
    );
  }
  writeEnvValues(envPath, {
    ALIYUN_NLS_APP_KEY: config.appKey,
    ALIYUN_ACCESS_KEY_ID: config.accessKeyId,
    ALIYUN_ACCESS_KEY_SECRET: config.accessKeySecret,
    ALIYUN_NLS_REGION_ID: config.regionId,
  });
  return getSpeechSettings(envPath);
}
