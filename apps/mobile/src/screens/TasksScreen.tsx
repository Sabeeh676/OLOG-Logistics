import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { apiRequest } from "@/api/client";
import { TaskCompleteModal } from "@/components/TaskCompleteModal";
import { ScreenHeader } from "@/components/ScreenHeader";
import { colors } from "@/theme";
import type { SessionUser, Task, TasksResponse } from "@/types/api";
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
} from "@/types/api";

type TasksScreenProps = {
  token: string;
  tenantId: string;
  user: SessionUser;
};

export function TasksScreen({ token, tenantId, user }: TasksScreenProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [completeTask, setCompleteTask] = useState<Task | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<"open" | "all">("open");

  const loadData = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<TasksResponse>("/api/v1/tasks/me", {
        token,
        tenantId,
      });
      setTasks(data.tasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tasks.");
    }
  }, [token, tenantId]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await loadData();
      setLoading(false);
    })();
  }, [loadData]);

  const startTask = async (taskId: string) => {
    setUpdatingId(taskId);
    setError("");
    setNotice("");
    try {
      const data = await apiRequest<{ task: Task; message: string }>(
        `/api/v1/tasks/${taskId}`,
        {
          method: "PATCH",
          token,
          tenantId,
          body: { status: "IN_PROGRESS" },
        }
      );
      setTasks((current) =>
        current.map((task) => (task.id === taskId ? data.task : task))
      );
      setNotice(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update task.");
    } finally {
      setUpdatingId(null);
    }
  };

  const visibleTasks =
    filter === "open"
      ? tasks.filter(
          (task) => task.status === "PENDING" || task.status === "IN_PROGRESS"
        )
      : tasks;

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.orange} />
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
        }
      >
        <ScreenHeader
          title="Tasks"
          subtitle={`${user.name} · Assigned work`}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        <View style={styles.filters}>
          <Pressable
            style={[styles.filterBtn, filter === "open" && styles.filterActive]}
            onPress={() => setFilter("open")}
          >
            <Text
              style={[
                styles.filterText,
                filter === "open" && styles.filterTextActive,
              ]}
            >
              Open
            </Text>
          </Pressable>
          <Pressable
            style={[styles.filterBtn, filter === "all" && styles.filterActive]}
            onPress={() => setFilter("all")}
          >
            <Text
              style={[
                styles.filterText,
                filter === "all" && styles.filterTextActive,
              ]}
            >
              All
            </Text>
          </Pressable>
        </View>

        {visibleTasks.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {filter === "open"
                ? "No open tasks. You're all caught up."
                : "No tasks assigned yet."}
            </Text>
          </View>
        ) : (
          visibleTasks.map((task) => (
            <View key={task.id} style={styles.card}>
              <Text style={styles.cardTitle}>{task.title}</Text>
              {task.description ? (
                <Text style={styles.cardBody}>{task.description}</Text>
              ) : null}
              <View style={styles.metaRow}>
                <Text style={styles.meta}>
                  {TASK_PRIORITY_LABELS[task.priority]} ·{" "}
                  {TASK_STATUS_LABELS[task.status]}
                </Text>
                {task.dueDate ? (
                  <Text style={styles.meta}>Due {task.dueDate}</Text>
                ) : null}
              </View>
              {task.status === "COMPLETED" && task.completionNotes ? (
                <Text style={styles.cardBody}>Notes: {task.completionNotes}</Text>
              ) : null}
              {task.status !== "COMPLETED" && task.status !== "CANCELLED" ? (
                <View style={styles.actions}>
                  {task.status === "PENDING" ? (
                    <Pressable
                      style={styles.secondaryBtn}
                      disabled={updatingId === task.id}
                      onPress={() => void startTask(task.id)}
                    >
                      <Text style={styles.secondaryBtnText}>Start</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    style={styles.primaryBtn}
                    disabled={updatingId === task.id}
                    onPress={() => setCompleteTask(task)}
                  >
                    <Text style={styles.primaryBtnText}>Complete</Text>
                  </Pressable>
                </View>
              ) : null}
              {task.photos.length > 0 ? (
                <Text style={styles.meta}>
                  {task.photos.length} completion photo(s) on file
                </Text>
              ) : null}
              {task.signatureUrl ? (
                <Text style={styles.meta}>Signed on completion</Text>
              ) : null}
            </View>
          ))
        )}
      </ScrollView>

      <TaskCompleteModal
        visible={Boolean(completeTask)}
        task={completeTask}
        token={token}
        tenantId={tenantId}
        onClose={() => setCompleteTask(null)}
        onCompleted={(task) => {
          setTasks((current) =>
            current.map((row) => (row.id === task.id ? task : row))
          );
          setNotice("Task completed with submission.");
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    paddingBottom: 40,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.canvas,
  },
  error: {
    marginHorizontal: 20,
    marginBottom: 12,
    color: colors.danger,
    fontSize: 14,
  },
  notice: {
    marginHorizontal: 20,
    marginBottom: 12,
    color: colors.success,
    fontSize: 14,
  },
  filters: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  filterBtn: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  filterActive: {
    backgroundColor: colors.orange,
    borderColor: colors.orange,
  },
  filterText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.navy,
  },
  filterTextActive: {
    color: colors.white,
  },
  empty: {
    marginHorizontal: 20,
    padding: 24,
    borderRadius: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: {
    textAlign: "center",
    color: colors.muted,
    fontSize: 14,
  },
  card: {
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.navy,
  },
  cardBody: {
    marginTop: 8,
    fontSize: 14,
    color: colors.muted,
    lineHeight: 20,
  },
  metaRow: {
    marginTop: 10,
    gap: 4,
  },
  meta: {
    fontSize: 12,
    color: colors.muted,
    fontWeight: "500",
  },
  actions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 14,
  },
  secondaryBtn: {
    flex: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    alignItems: "center",
  },
  secondaryBtnText: {
    fontWeight: "600",
    color: colors.navy,
    fontSize: 14,
  },
  primaryBtn: {
    flex: 1,
    borderRadius: 8,
    backgroundColor: colors.success,
    paddingVertical: 10,
    alignItems: "center",
  },
  primaryBtnText: {
    fontWeight: "700",
    color: colors.white,
    fontSize: 14,
  },
});
