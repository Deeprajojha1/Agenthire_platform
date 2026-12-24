import Candidate from "../models/Candidate.js";
import Workflow from "../models/Workflow.js";
import WorkflowLog from "../models/WorkflowLog.js";

function distribution(items) {
  return items.map((item) => ({ label: item._id || "unknown", value: item.count }));
}

export async function getAnalytics() {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const [candidateCount, workflowCount, completed, shortlisted, candidateStatuses, workflowStatuses, averageMatch, applicationsByDay, agentMetrics] = await Promise.all([
    Candidate.countDocuments(),
    Workflow.countDocuments(),
    Workflow.countDocuments({ status: "completed" }),
    Candidate.countDocuments({ status: "shortlist" }),
    Candidate.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Workflow.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Candidate.aggregate([
      { $match: { match_score: { $type: "number" } } },
      { $group: { _id: null, value: { $avg: "$match_score" } } }
    ]),
    Candidate.aggregate([
      { $match: { created_at: { $gte: sevenDaysAgo } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$created_at" } }, value: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]),
    WorkflowLog.aggregate([
      { $group: { _id: { agent_name: "$agent_name", status: "$status" }, count: { $sum: 1 } } },
      { $sort: { "_id.agent_name": 1 } }
    ])
  ]);

  const executionByAgent = new Map();
  for (const item of agentMetrics) {
    const name = item._id.agent_name || "unknown";
    const metric = executionByAgent.get(name) || { agent_name: name, count: 0, success: 0, failed: 0, waiting: 0 };
    metric.count += item.count;
    if (item._id.status === "success") metric.success += item.count;
    if (item._id.status === "failed") metric.failed += item.count;
    if (item._id.status === "waiting_approval") metric.waiting += item.count;
    executionByAgent.set(name, metric);
  }

  return {
    candidate_count: candidateCount,
    workflow_count: workflowCount,
    shortlist_rate: candidateCount ? Math.round((shortlisted / candidateCount) * 100) : 0,
    workflow_completion_rate: workflowCount ? Math.round((completed / workflowCount) * 100) : 0,
    average_match_score: Math.round(averageMatch[0]?.value || 0),
    candidate_status_distribution: distribution(candidateStatuses),
    workflow_status_distribution: distribution(workflowStatuses),
    applications_by_day: applicationsByDay.map((item) => ({ date: item._id, value: item.value })),
    agent_execution_metrics: [...executionByAgent.values()]
  };
}
