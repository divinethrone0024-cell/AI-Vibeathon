
import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Camera,
  Clock3,
  Download,
  Play,
  ShieldCheck,
  TrendingUp,
  Video,
  Workflow,
} from "lucide-react";
import {
  Area,
  AreaChart,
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

type Period = 7 | 30 | 90;

type DailyRecord = {
  date: string;
  events: number;
  detections: number;
  alerts: number;
  executions: number;
};

const generateDemoData = (): DailyRecord[] => {
  const records: DailyRecord[] = [];

  for (let i = 89; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);

    const dayFactor = Math.sin(i * 0.47);
    const weeklyFactor = Math.cos(i * 0.21);

    const events = Math.max(
      20,
      Math.round(115 + dayFactor * 35 + weeklyFactor * 24)
    );

    const detections = Math.round(events * 0.68);
    const alerts = Math.max(2, Math.round(events * 0.13));
    const executions = Math.max(
      5,
      Math.round(38 + dayFactor * 12 + weeklyFactor * 8)
    );

    records.push({
      date: date.toISOString().slice(0, 10),
      events,
      detections,
      alerts,
      executions,
    });
  }

  return records;
};

const CATEGORY_DATA = [
  { name: "Person detection", value: 42 },
  { name: "Vehicle detection", value: 27 },
  { name: "Unattended object", value: 16 },
  { name: "Restricted area", value: 10 },
  { name: "Other events", value: 5 },
];

const HOURLY_DATA = [
  { hour: "00:00", events: 18 },
  { hour: "02:00", events: 12 },
  { hour: "04:00", events: 9 },
  { hour: "06:00", events: 24 },
  { hour: "08:00", events: 48 },
  { hour: "10:00", events: 72 },
  { hour: "12:00", events: 64 },
  { hour: "14:00", events: 81 },
  { hour: "16:00", events: 93 },
  { hour: "18:00", events: 76 },
  { hour: "20:00", events: 51 },
  { hour: "22:00", events: 29 },
];

const SEVERITY_DATA = [
  { name: "Critical", value: 8, color: "#F87171" },
  { name: "High", value: 19, color: "#FB923C" },
  { name: "Medium", value: 34, color: "#FBBF24" },
  { name: "Low", value: 39, color: "#34D399" },
];

const numberFormat = (value: number) =>
  new Intl.NumberFormat("en-IN").format(value);

function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof Activity;
  color: string;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-[#0D1521] p-5 transition hover:border-white/[0.14]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-400">{title}</p>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-white">
            {value}
          </p>
        </div>

        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${color}`}>
          <Icon size={19} />
        </div>
      </div>

      <div className="mt-4 flex items-center gap-1.5">
        <span className="text-[10px] leading-5 text-slate-500">
          {subtitle}
        </span>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  description,
  children,
  className = "",
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`min-w-0 rounded-2xl border border-white/[0.07] bg-[#0D1521] p-5 md:p-6 ${className}`}
    >
      <div className="mb-6">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <p className="mt-1 text-[11px] text-slate-500">{description}</p>
      </div>
      {children}
    </section>
  );
}

export default function AnalyticsDashboard() {
  const [period, setPeriod] = useState<Period>(30);

  const allData = useMemo(() => generateDemoData(), []);

  const data = useMemo(
    () => allData.slice(-period),
    [allData, period]
  );

  const totals = useMemo(
    () =>
      data.reduce(
        (result, item) => ({
          events: result.events + item.events,
          detections: result.detections + item.detections,
          alerts: result.alerts + item.alerts,
          executions: result.executions + item.executions,
        }),
        { events: 0, detections: 0, alerts: 0, executions: 0 }
      ),
    [data]
  );

  const averageEvents = Math.round(totals.events / data.length);
  const detectionRate =
    totals.events > 0
      ? Math.round((totals.detections / totals.events) * 100)
      : 0;

  const formattedData = useMemo(
    () =>
      data.map((item) => ({
        ...item,
        label: new Date(`${item.date}T00:00:00`).toLocaleDateString(
          undefined,
          { day: "numeric", month: "short" }
        ),
      })),
    [data]
  );

  const handleExport = () => {
    const headers = [
      "Date",
      "Events",
      "Detections",
      "Alerts",
      "Workflow Executions",
    ];

    const rows = data.map((item) => [
      item.date,
      item.events,
      item.detections,
      item.alerts,
      item.executions,
    ]);

    const csv = [
      headers.join(","),
      ...rows.map((row) => row.join(",")),
    ].join("\n");

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `nexus-analytics-${period}-days.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  };

  const tooltipStyle = {
    backgroundColor: "#111C2B",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: "10px",
    color: "#E2E8F0",
    fontSize: "11px",
  };

  return (
    <div className="w-full space-y-6 p-4 md:p-8">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div>
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-blue-300">
            <Activity size={12} />
            OPERATIONAL INTELLIGENCE
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-white md:text-3xl">
            Analytics Dashboard
          </h2>

          <p className="mt-2 max-w-2xl text-xs leading-6 text-slate-400 md:text-sm">
            Monitor activity, detection patterns, alerts and workflow
            execution trends across your organization.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-[10px] font-medium text-amber-300">
            <Activity size={13} />
            Demo Data
          </div>

          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-[11px] font-medium text-slate-300 transition hover:border-blue-500/30 hover:bg-blue-500/10 hover:text-blue-300"
          >
            <Download size={14} />
            Export CSV
          </button>
        </div>
      </div>

      {/* FILTER */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0D1521] p-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <CalendarDays size={15} />
          Analytics time range
        </div>

        <div className="flex flex-wrap gap-2">
          {([7, 30, 90] as Period[]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setPeriod(value)}
              className={`rounded-lg border px-4 py-2 text-[11px] font-medium transition ${
                period === value
                  ? "border-blue-500/30 bg-blue-500/10 text-blue-300"
                  : "border-white/[0.07] text-slate-400 hover:bg-white/[0.04] hover:text-white"
              }`}
            >
              {value} days
            </button>
          ))}
        </div>
      </div>

      {/* KPI CARDS */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Total Events"
          value={numberFormat(totals.events)}
          subtitle="Recorded sample events in selected period"
          icon={Activity}
          color="bg-blue-500/10 text-blue-300"
        />

        <MetricCard
          title="Detections"
          value={numberFormat(totals.detections)}
          subtitle={`${detectionRate}% of sample events`}
          icon={ShieldCheck}
          color="bg-emerald-500/10 text-emerald-300"
        />

        <MetricCard
          title="Alerts Generated"
          value={numberFormat(totals.alerts)}
          subtitle="Sample alert events"
          icon={Bell}
          color="bg-orange-500/10 text-orange-300"
        />

        <MetricCard
          title="Workflow Executions"
          value={numberFormat(totals.executions)}
          subtitle="Sample workflow execution records"
          icon={Workflow}
          color="bg-violet-500/10 text-violet-300"
        />
      </div>

      {/* ACTIVITY TREND */}
      <ChartCard
        title="Activity overview"
        description={`Daily event and detection trends over the last ${period} days`}
      >
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={formattedData}>
              <defs>
                <linearGradient id="eventGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="detectionGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#34D399" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#34D399" stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid
                stroke="rgba(255,255,255,0.06)"
                vertical={false}
              />

              <XAxis
                dataKey="label"
                tick={{ fill: "#64748B", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                minTickGap={period === 7 ? 15 : 35}
              />

              <YAxis
                tick={{ fill: "#64748B", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                width={35}
              />

              <Tooltip contentStyle={tooltipStyle} />

              <Legend
                wrapperStyle={{
                  fontSize: "10px",
                  color: "#94A3B8",
                }}
              />

              <Area
                type="monotone"
                dataKey="events"
                name="Events"
                stroke="#3B82F6"
                strokeWidth={2}
                fill="url(#eventGradient)"
              />

              <Area
                type="monotone"
                dataKey="detections"
                name="Detections"
                stroke="#34D399"
                strokeWidth={2}
                fill="url(#detectionGradient)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* SECONDARY CHARTS */}
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard
          title="Detection categories"
          description="Distribution of sample detection types"
        >
          <div className="grid items-center gap-4 sm:grid-cols-[1fr_1fr]">
            <div className="h-[230px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={CATEGORY_DATA}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={58}
                    outerRadius={88}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {CATEGORY_DATA.map((_, index) => (
                      <Cell
                        key={index}
                        fill={
                          ["#3B82F6", "#8B5CF6", "#06B6D4", "#F59E0B", "#64748B"][
                            index
                          ]
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-3">
              {CATEGORY_DATA.map((item, index) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{
                        backgroundColor: [
                          "#3B82F6",
                          "#8B5CF6",
                          "#06B6D4",
                          "#F59E0B",
                          "#64748B",
                        ][index],
                      }}
                    />
                    <span className="truncate text-[10px] text-slate-400">
                      {item.name}
                    </span>
                  </div>

                  <span className="text-[10px] font-semibold text-slate-200">
                    {item.value}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </ChartCard>

        <ChartCard
          title="Alert severity distribution"
          description="Sample alerts grouped by severity"
        >
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={SEVERITY_DATA}
                layout="vertical"
                margin={{ left: 10, right: 15 }}
              >
                <CartesianGrid
                  stroke="rgba(255,255,255,0.06)"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  tick={{ fill: "#64748B", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fill: "#94A3B8", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={65}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar
                  dataKey="value"
                  name="Alert share"
                  radius={[0, 5, 5, 0]}
                  barSize={18}
                >
                  {SEVERITY_DATA.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* HOURLY ACTIVITY */}
      <ChartCard
        title="Activity by time of day"
        description="Illustrative distribution of events across a 24-hour period"
      >
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={HOURLY_DATA}>
              <CartesianGrid
                stroke="rgba(255,255,255,0.06)"
                vertical={false}
              />
              <XAxis
                dataKey="hour"
                tick={{ fill: "#64748B", fontSize: 9 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: "#64748B", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar
                dataKey="events"
                name="Events"
                fill="#6366F1"
                radius={[5, 5, 0, 0]}
                barSize={25}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* INSIGHTS */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-4">
          <div className="flex items-center gap-2 text-blue-300">
            <TrendingUp size={16} />
            <span className="text-xs font-semibold">Average daily events</span>
          </div>
          <p className="mt-3 text-2xl font-semibold text-white">
            {numberFormat(averageEvents)}
          </p>
          <p className="mt-1 text-[10px] text-slate-500">
            Average sample events per day
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-4">
          <div className="flex items-center gap-2 text-emerald-300">
            <ShieldCheck size={16} />
            <span className="text-xs font-semibold">Detection ratio</span>
          </div>
          <p className="mt-3 text-2xl font-semibold text-white">
            {detectionRate}%
          </p>
          <p className="mt-1 text-[10px] text-slate-500">
            Sample detections divided by sample events
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-4">
          <div className="flex items-center gap-2 text-orange-300">
            <AlertTriangle size={16} />
            <span className="text-xs font-semibold">Alert share</span>
          </div>
          <p className="mt-3 text-2xl font-semibold text-white">
            {totals.events
              ? Math.round((totals.alerts / totals.events) * 100)
              : 0}%
          </p>
          <p className="mt-1 text-[10px] text-slate-500">
            Sample alerts relative to sample events
          </p>
        </div>
      </div>

      {/* FOOTER */}
      <div className="flex flex-col justify-between gap-3 border-t border-white/[0.06] pt-5 text-[10px] text-slate-600 sm:flex-row">
        <span>NEXUS Vision · Organization Analytics</span>
        <span className="inline-flex items-center gap-1.5">
          <Clock3 size={12} />
          Demonstration analytics · Not connected to live detection data
        </span>
      </div>
    </div>
  );
}
