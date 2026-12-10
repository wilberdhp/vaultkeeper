"use client";

// F2-02 — 4 gráficos Recharts: distribución por tipo, actividad 6 meses,
// top categorías y salud por edad de contraseñas. Todo calculado en cliente.
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { activityByMonth, passwordAgeBuckets, topCategories } from "@/modules/vault/aging";
import { ITEM_TYPES } from "@/modules/vault/item-payloads";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

const PALETTE = ["#2563eb", "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="vk-panel rounded-xl p-4">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <div className="h-56">{children}</div>
    </section>
  );
}

export function Charts() {
  const { t } = useI18n();
  const items = useVaultStore((s) => s.items);
  const categories = useVaultStore((s) => s.categories);

  const byType = ITEM_TYPES.map((type, index) => ({
    name: t(`type.${type}`),
    value: items.filter((i) => i.itemType === type && !i.deleted).length,
    color: PALETTE[index % PALETTE.length] as string,
  })).filter((entry) => entry.value > 0);

  const activity = activityByMonth(items);
  const health = passwordAgeBuckets(items);
  const topCats = topCategories(items, categories, (c) =>
    c.systemKey !== null ? t(`cat.${c.systemKey}`) : (c.name ?? "—"),
  );

  // F4-05 — Secretos por proyecto (items con projectId asignado).
  const projects = useVaultStore((s) => s.projects);
  const byProject = projects
    .map((project) => ({
      name: project.name,
      count: items.filter((i) => !i.deleted && i.projectId === project.id).length,
    }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);

  const hasData = items.filter((i) => !i.deleted).length > 0;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title={t("dash.chart.byType")}>
        {byType.length === 0 ? (
          <p className="vk-muted text-sm">{t("dash.noData")}</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={byType} dataKey="value" nameKey="name" innerRadius={40} outerRadius={70}>
                {byType.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        )}
      </ChartCard>
      <ChartCard title={t("dash.chart.activity")}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={activity}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1f2a44" />
            <XAxis dataKey="month" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="created" name={t("dash.chart.created")} fill="#2563eb" radius={[4, 4, 0, 0]} />
            <Bar dataKey="updated" name={t("dash.chart.updated")} fill="#10b981" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard title={t("dash.chart.topCategories")}>
        {topCats.length === 0 ? (
          <p className="vk-muted text-sm">{t("dash.noData")}</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topCats} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2a44" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>
      <ChartCard title={t("dash.chart.health")}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={health}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1f2a44" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
              {health.map((_, index) => (
                <Cell key={index} fill={PALETTE[index % PALETTE.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard title={t("dash.chart.byProject")}>
        {byProject.length === 0 ? (
          <p className="vk-muted text-sm">{t("dash.noData")}</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byProject} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2a44" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>
    </div>
  );
}
