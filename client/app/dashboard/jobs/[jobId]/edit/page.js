"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { JobForm } from "../../../../../components/jobs/JobForm.js";
import { PageLoader } from "../../../../../components/ui/PageLoader.js";
import { ErrorState } from "../../../../../components/ui/ErrorState.js";
import { api } from "../../../../../lib/api.js";

export default function EditJobPage() {
  const { jobId } = useParams();
  const router = useRouter();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setJob(await api(`/jobs/${jobId}`));
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [jobId]);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(payload) {
    setLoading(true);
    try {
      await api(`/jobs/${jobId}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      toast.success("Job updated");
      router.push("/dashboard/jobs");
    } catch (error) {
      toast.error(error.message || "Unable to update the job. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!job && !error) return <PageLoader label="Loading job..." />;
  if (!job && error) return <ErrorState error={error} onRetry={load} title="Unable to load this job" />;

  return <JobForm initialJob={job} loading={loading} mode="edit" onSubmit={submit} />;
}
