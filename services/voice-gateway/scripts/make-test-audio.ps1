$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Speech

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$gatewayDir = Split-Path -Parent $scriptDir
$outputDir = Join-Path $gatewayDir "test-audio"
$outputPath = Join-Path $outputDir "offerloop-interview-answer.wav"

New-Item -ItemType Directory -Force -Path $outputDir | Out-Null

$synthesizer = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    $voice = $synthesizer.GetInstalledVoices().VoiceInfo |
        Where-Object { $_.Culture.Name -eq "zh-CN" } |
        Select-Object -First 1

    if (-not $voice) {
        throw "未找到 zh-CN Windows 语音，请先安装中文语音包。"
    }

    $synthesizer.SelectVoice($voice.Name)
    $synthesizer.SetOutputToWaveFile($outputPath)
    $synthesizer.Speak(
        "首先我会基于业务唯一键实现幂等，例如建立去重表或唯一索引，" +
        "然后检查消息确认时机和重试策略。"
    )
} finally {
    $synthesizer.Dispose()
}

Write-Host "Generated: $outputPath"

