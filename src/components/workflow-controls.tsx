"use client";
import { controlWorkflow, retryJob } from "@/actions/publishing";
import { ActionButton } from "./action-button";

export function WorkflowControls({ runId, status, paused }: { runId: string; status: string; paused: boolean }) {
  if (status === "COMPLETED") return null;
  const go = (op: "pause" | "resume" | "retry") => () => controlWorkflow({ runId, op });
  return (
    <>
      {status === "ERROR" && <ActionButton size="sm" action={go("retry")} success="Reintentando">Reintentar</ActionButton>}
      {paused ? <ActionButton size="sm" action={go("resume")} success="Proceso reanudado">Reanudar</ActionButton> : status !== "ERROR" && <ActionButton size="sm" variant="outline" action={go("pause")} success="Proceso en pausa. La tarea en curso terminará antes de parar.">Pausar</ActionButton>}
    </>
  );
}
export const RetryJob = ({ jobId }: { jobId: string }) => <ActionButton size="sm" variant="outline" action={() => retryJob({ jobId })} success="Tarea en cola">Reintentar</ActionButton>;
