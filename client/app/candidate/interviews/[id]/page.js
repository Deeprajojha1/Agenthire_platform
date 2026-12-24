"use client";

import { ArrowLeft, CalendarClock, CheckCircle2, Mic, Send, Square, Volume2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../../../components/ui/Button.js";
import { PageLoader } from "../../../../components/ui/PageLoader.js";
import { ErrorState } from "../../../../components/ui/ErrorState.js";
import { Textarea } from "../../../../components/ui/Textarea.js";
import { api } from "../../../../lib/api.js";
import { formatDateTime, interviewInfo, toneClasses } from "../interviewHelpers.js";

const starterCode = {
  javascript: `function solution() {\n  // Write your answer here\n}\n`,
  typescript: `function solution(): void {\n  // Write your answer here\n}\n`,
  python: `def solution():\n    # Write your answer here\n    pass\n`,
  java: `class Solution {\n  // Write your answer here\n}\n`,
  "c++": `#include <iostream>\nusing namespace std;\n\nint main() {\n  // Write your answer here\n  return 0;\n}\n`
};

const supportedCodeLanguages = ["javascript", "typescript", "python", "java", "c++"];

function normalizeCodeLanguage(value) {
  const language = String(value || "").trim().toLowerCase();
  if (language === "c" || language === "cpp" || language === "c plus plus") return "c++";
  return supportedCodeLanguages.includes(language) ? language : "";
}

function selectedCodeLanguages(values) {
  const languages = [...new Set((values || []).map(normalizeCodeLanguage).filter(Boolean))];
  return languages.length ? languages : ["javascript"];
}

function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function CandidateInterviewQuestionsPage() {
  const params = useParams();
  const router = useRouter();
  const applicationId = params?.id;
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);
  const [language, setLanguage] = useState("javascript");
  const [code, setCode] = useState(starterCode.javascript);
  const [micReady, setMicReady] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [interview, setInterview] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [manualText, setManualText] = useState("");
  const [audioBlob, setAudioBlob] = useState(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [autoCompleting, setAutoCompleting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const startedAtRef = useRef(0);

  async function load() {
    setError("");
    try {
      setData(await api("/candidate/notifications"));
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    load();
  }, []);

  useEffect(() => () => {
    window.speechSynthesis?.cancel();
  }, []);

  function playBrowserVoice(text) {
    if (!text || !("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      return false;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = navigator.language || "en-US";
    utterance.rate = 0.95;
    utterance.onerror = () => setStatusMessage("Audio playback is unavailable. Please use the text question.");
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    return true;
  }

  function changeLanguage(nextLanguage) {
    setLanguage(nextLanguage);
    setCode(starterCode[nextLanguage] || "");
  }

  async function startInterviewSession() {
    setBusy(true);
    setStatusMessage("");
    try {
      const result = await api(`/candidate/interviews/${applicationId}/start`, {
        method: "POST",
        body: JSON.stringify({
          difficulty: fixedDifficulty,
          microphone_ready: micReady,
          camera_ready: cameraReady
        })
      });
      setInterview(result.interview);
      setCurrentIndex(0);
    } catch (err) {
      setStatusMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function loadQuestionAudio(question) {
    if (!interview || !question) return;
    setBusy(true);
    setStatusMessage("");
    try {
      const result = await api(`/candidate/interviews/session/${interview._id}/questions/${question.id}/audio`, { method: "POST" });
      const nextQuestion = result.question;
      setInterview((current) => ({
        ...current,
        questions: current.questions.map((item) => item.id === nextQuestion.id ? nextQuestion : item)
      }));
      if (nextQuestion.audio_url) {
        new Audio(nextQuestion.audio_url).play().catch(() => {
          if (playBrowserVoice(nextQuestion.prompt)) {
            setStatusMessage("Playing the question using your browser's voice.");
          } else {
            setStatusMessage("Audio playback was blocked. Please use the text question.");
          }
        });
      } else if (playBrowserVoice(nextQuestion.prompt)) {
        setStatusMessage("Playing the question using your browser's voice.");
      } else {
        setStatusMessage("Voice audio is unavailable. Please use the text question.");
      }
    } catch (err) {
      setStatusMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function testDevice(kind) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(kind === "camera" ? { video: true } : { audio: true });
      stream.getTracks().forEach((track) => track.stop());
      if (kind === "camera") setCameraReady(true);
      if (kind === "microphone") setMicReady(true);
    } catch {
      setStatusMessage(`${kind === "camera" ? "Camera" : "Microphone"} test failed. You can continue with manual text answers.`);
    }
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setAudioBlob(new Blob(chunksRef.current, { type: "audio/webm" }));
      };
      recorderRef.current = recorder;
      startedAtRef.current = Date.now();
      recorder.start();
      setRecording(true);
    } catch {
      setStatusMessage("Recording failed. Please type your answer manually.");
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
    setRecording(false);
  }

  async function submitCurrentAnswer() {
    const question = interview?.questions?.[currentIndex];
    if (!interview || !question) return;
    setBusy(true);
    setStatusMessage("");
    try {
      const form = new FormData();
      form.set("question_id", question.id);
      form.set("manual_text", manualText);
      form.set("language", language);
      form.set("duration", startedAtRef.current ? String(Math.round((Date.now() - startedAtRef.current) / 1000)) : "0");
      if (question.type === "coding") form.set("code", code);
      if (audioBlob) form.set("recording", audioBlob, `${question.id}.webm`);
      await api(`/candidate/interviews/session/${interview._id}/answers`, { method: "POST", body: form });
      setManualText("");
      setAudioBlob(null);
      if (currentIndex < interview.questions.length - 1) {
        setCurrentIndex((value) => value + 1);
      } else {
        const result = await api(`/candidate/interviews/session/${interview._id}/complete`, { method: "POST" });
        setInterview(result.interview);
        setStatusMessage("Interview completed. Your answers and evaluation summary were saved.");
      }
    } catch (err) {
      setStatusMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  const item = data?.applications?.find((application) => String(application.application.id) === String(applicationId));
  const info = item ? interviewInfo(item, now) : null;
  const Icon = info?.Icon;
  const activeQuestion = interview?.questions?.[currentIndex];
  const fixedDifficulty = item?.interview?.difficulty || item?.workflow?.interview_difficulty || item?.workflow?.context?.interviewDifficulty || info?.difficulty || "standard";
  const codingLanguageOptions = selectedCodeLanguages(
    interview?.preferred_languages
      || item?.interview?.preferred_languages
      || item?.workflow?.context?.preferredLanguages
      || [interview?.preferred_language || item?.interview?.preferred_language]
  );
  const codingLanguageKey = codingLanguageOptions.join("|");
  const interviewEndsAt = interview?.ends_at || info?.endsAt || null;
  const remainingMs = interviewEndsAt ? new Date(interviewEndsAt).getTime() - now : null;
  const timerActive = interview?.status === "in_progress" && typeof remainingMs === "number";
  const timeEnded = timerActive && remainingMs <= 0;

  useEffect(() => {
    if (!item?.interview || interview) return;
    setInterview(item.interview);
    const availableLanguages = codingLanguageKey ? codingLanguageKey.split("|") : ["javascript"];
    const nextLanguage = normalizeCodeLanguage(item.interview.preferred_language) || availableLanguages[0];
    setLanguage(nextLanguage);
    setCode(starterCode[nextLanguage] || "");
    setCurrentIndex(Math.min(item.interview.answers?.length || 0, Math.max((item.interview.questions?.length || 1) - 1, 0)));
  }, [codingLanguageKey, interview, item]);

  useEffect(() => {
    if (interview || !item) return;
    const nextLanguage = codingLanguageKey ? codingLanguageKey.split("|")[0] : "javascript";
    setLanguage(nextLanguage);
    setCode(starterCode[nextLanguage] || "");
  }, [codingLanguageKey, interview, item]);

  useEffect(() => {
    if (!timeEnded || autoCompleting || !interview?._id) return;
    setAutoCompleting(true);
    setStatusMessage("Interview time ended. Completing your attempt...");
    api(`/candidate/interviews/session/${interview._id}/complete`, { method: "POST" })
      .then((result) => {
        setInterview(result.interview);
        setStatusMessage("Interview completed. Your answers and evaluation summary were saved.");
      })
      .catch((err) => setStatusMessage(err.message))
      .finally(() => setAutoCompleting(false));
  }, [autoCompleting, interview?._id, timeEnded]);

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <button
            type="button"
            onClick={() => router.back()}
            className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
            aria-label="Go back"
          >
            <ArrowLeft size={16} />
          </button>
          <p className="text-sm font-medium text-teal-700">Interview Questions</p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-950">{item?.application?.job?.title || "Interview"}</h1>
        </div>
      </div>

      {!data && !error && <PageLoader label="Loading questions..." className="min-h-80" />}
      {error && <ErrorState error={error} onRetry={load} title="Unable to load interview questions" />}

      {data && !item && (
        <div className="mt-6 rounded-md border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
          Interview application was not found.
        </div>
      )}

      {item && info && (
        <div className="mt-6 space-y-5">
          <section className="rounded-md border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-teal-700">
                  <CalendarClock size={16} />
                  Time: {formatDateTime(info.scheduledAt)} - {formatDateTime(info.endsAt)}
                </div>
                <h2 className="mt-2 text-lg font-semibold text-slate-950">{info.label}</h2>
                <p className="mt-1 text-sm text-slate-600">{info.message}</p>
              </div>
              <div className={`flex min-w-56 items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium ${toneClasses(info.tone)}`}>
                {Icon && <Icon size={16} />}
                {info.label}
              </div>
            </div>
          </section>

          {!info.canStart && (
            <section className="rounded-md border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
              Questions will open here after the scheduled interview time.
            </section>
          )}

          {info.canStart && (
            <section className="space-y-5 rounded-md border border-slate-200 bg-white p-5 shadow-sm">
              {!interview && (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-950">Interview Setup</h2>
                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      <div className="text-sm font-medium text-slate-700">
                        Difficulty
                        <div className="mt-2 flex h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm font-semibold capitalize text-slate-800">
                          {fixedDifficulty}
                        </div>
                      </div>
                      <div className="text-sm font-medium text-slate-700 md:col-span-2">
                        Interview window
                        <div className="mt-2 flex h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800">
                          {formatDateTime(info.scheduledAt)} - {formatDateTime(info.endsAt)}
                        </div>
                      </div>
                      <label className="text-sm font-medium text-slate-700">
                        Preferred language
                        <select value={language} onChange={(event) => changeLanguage(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100">
                          <option value="javascript">JavaScript</option>
                          <option value="typescript">TypeScript</option>
                          <option value="python">Python</option>
                        </select>
                      </label>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button type="button" variant={micReady ? "primary" : "outline"} onClick={() => testDevice("microphone")}>Microphone Test</Button>
                      <Button type="button" variant={cameraReady ? "primary" : "outline"} onClick={() => testDevice("camera")}>Camera Test</Button>
                      <Button type="button" onClick={startInterviewSession} disabled={busy || !micReady || !cameraReady}>
                        {busy ? "Starting..." : "Ready and Start Attempt"}
                      </Button>
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                    <h2 className="text-lg font-semibold text-slate-950">Before You Start</h2>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <div className="flex gap-3 rounded-md bg-white p-3 text-sm text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                        <span>Enable your microphone and complete the microphone test.</span>
                      </div>
                      <div className="flex gap-3 rounded-md bg-white p-3 text-sm text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                        <span>Enable your camera and complete the camera test.</span>
                      </div>
                      <div className="flex gap-3 rounded-md bg-white p-3 text-sm text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                        <span>Use a stable internet connection and stay on this page during the interview.</span>
                      </div>
                      <div className="flex gap-3 rounded-md bg-white p-3 text-sm text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                        <span>Keep your resume, project details, and coding environment ready.</span>
                      </div>
                      <div className="flex gap-3 rounded-md bg-white p-3 text-sm text-slate-700 md:col-span-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                        <span>Answer each question clearly. If voice transcription is unavailable, type your answer manually.</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {interview && activeQuestion && interview.status !== "completed" && (
                <div className="space-y-5">
                  <div>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <h2 className="text-lg font-semibold text-slate-950">AI Asked Question</h2>
                      <div className="flex flex-wrap gap-2">
                        <span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-700">
                          {currentIndex + 1} / {interview.questions.length}
                        </span>
                        {timerActive && (
                          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${remainingMs <= 60000 ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-700"}`}>
                            Time left: {formatDuration(remainingMs)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-[auto_1fr_auto] items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 px-3"
                        onClick={() => setCurrentIndex((value) => Math.max(0, value - 1))}
                        disabled={currentIndex === 0 || busy}
                      >
                        Previous
                      </Button>
                      <div className="flex min-w-0 justify-center gap-1">
                        {interview.questions.map((question, index) => (
                          <span
                            key={question.id}
                            className={`h-2 w-8 rounded-full ${index === currentIndex ? "bg-teal-700" : index < currentIndex ? "bg-emerald-400" : "bg-slate-200"}`}
                          />
                        ))}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 px-3"
                        onClick={() => setCurrentIndex((value) => Math.min(interview.questions.length - 1, value + 1))}
                        disabled={currentIndex >= interview.questions.length - 1 || busy}
                      >
                        Next
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-medium uppercase text-slate-500">Question {currentIndex + 1} of {interview.questions.length}</p>
                    <h2 className="mt-2 text-lg font-semibold capitalize text-slate-950">{activeQuestion.type} Question</h2>
                    <p className="mt-3 text-sm leading-6 text-slate-700">{activeQuestion.prompt}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button type="button" variant="outline" onClick={() => loadQuestionAudio(activeQuestion)} disabled={busy}>
                        <Volume2 size={16} /> Play Question
                      </Button>
                      {!recording && <Button type="button" variant="outline" onClick={startRecording} disabled={autoCompleting || timeEnded}><Mic size={16} /> Record Answer</Button>}
                      {recording && <Button type="button" variant="danger" onClick={stopRecording}><Square size={16} /> Stop Recording</Button>}
                      {audioBlob && <span className="inline-flex h-10 items-center rounded-md bg-emerald-50 px-3 text-sm font-medium text-emerald-700">Recording ready</span>}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Manual Answer Fallback</h3>
                    <Textarea className="mt-2 min-h-32" value={manualText} onChange={(event) => setManualText(event.target.value)} placeholder="Type your answer if voice transcription is unavailable or you prefer text." />
                  </div>

                  {activeQuestion.type === "coding" && (
                    <div>
                      <h2 className="text-lg font-semibold text-slate-950">Coding Task</h2>
                      <p className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">{activeQuestion.coding_task || activeQuestion.prompt}</p>
                      <div className="mt-4 overflow-hidden rounded-md border border-slate-200">
                        <div className="flex flex-col gap-3 border-b border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-sm font-semibold text-slate-900">Code Editor</p>
                          <select value={language} onChange={(event) => changeLanguage(event.target.value)} className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-teal-700 focus:ring-2 focus:ring-teal-100">
                            {codingLanguageOptions.map((option) => (
                              <option key={option} value={option}>{option === "c++" ? "C++" : option[0].toUpperCase() + option.slice(1)}</option>
                            ))}
                          </select>
                        </div>
                        <Textarea
                          value={code}
                          onChange={(event) => setCode(event.target.value)}
                          spellCheck={false}
                          className="min-h-[420px] rounded-none border-0 bg-slate-950 font-mono text-sm leading-6 text-slate-100 outline-none placeholder:text-slate-500 focus:ring-0"
                        />
                      </div>
                    </div>
                  )}

                  <Button type="button" onClick={submitCurrentAnswer} disabled={busy || autoCompleting || timeEnded}>
                    <Send size={16} /> {autoCompleting ? "Completing..." : currentIndex < interview.questions.length - 1 ? "Submit and Next" : "Submit and Complete"}
                  </Button>
                </div>
              )}

              {interview?.status === "completed" && (
                <div className="space-y-4">
                  <div className="rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                    Interview completed. Overall score: {interview.overall_score ?? "Pending"} - Recommendation: {interview.recommendation || "Pending recruiter review"}
                  </div>
                </div>
              )}

              {statusMessage && <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-700">{statusMessage}</p>}
            </section>
          )}

          <Button type="button" variant="outline" onClick={() => router.push("/candidate/interviews")}>Back to interviews</Button>
        </div>
      )}
    </>
  );
}
