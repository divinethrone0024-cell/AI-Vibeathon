
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  AudioWaveform,
  Bell,
  Camera,
  CheckCircle2,
  Clock3,
  Cpu,
  Radar,
  ShieldAlert,
  Video,
  Workflow,
  XCircle,
} from "lucide-react";

type OverviewProps = {
  onNavigate: (page: string) => void;
};

const cameraData = [
  {
    id: "CAM-001",
    name: "Main Entrance",
    location: "North Gate",
    status: "Online",
    activity: "Person detected",
    time: "Just now",
  },
  {
    id: "CAM-002",
    name: "North Corridor",
    location: "Building A",
    status: "Online",
    activity: "No active events",
    time: "2 min ago",
  },
  {
    id: "CAM-003",
    name: "Parking Area",
    location: "West Wing",
    status: "Offline",
    activity: "Connection lost",
    time: "8 min ago",
  },
  {
    id: "CAM-004",
    name: "Server Room",
    location: "Restricted Area",
    status: "Online",
    activity: "Zone monitoring active",
    time: "1 min ago",
  },
];

const recentAlerts = [
  {
    id: "ALT-1042",
    title: "Unattended object detected",
    source: "Main Entrance · CAM-001",
    severity: "Critical",
    time: "3 min ago",
  },
  {
    id: "ALT-1041",
    title: "Restricted zone entry",
    source: "Server Room · CAM-004",
    severity: "High",
    time: "18 min ago",
  },
  {
    id: "ALT-1040",
    title: "Multiple persons detected",
    source: "North Corridor · CAM-002",
    severity: "Medium",
    time: "42 min ago",
  },
];

const activityData = [
  {
    icon: CheckCircle2,
    color: "text-emerald-400",
    message: "Workflow execution completed",
    detail: "People Detection · CAM-002",
    time: "2 min ago",
  },
  {
    icon: ShieldAlert,
    color: "text-red-400",
    message: "Critical alert generated",
    detail: "Unattended Object Detection",
    time: "3 min ago",
  },
  {
    icon: Camera,
    color: "text-blue-400",
    message: "Camera source connected",
    detail: "CAM-004 · Server Room",
    time: "12 min ago",
  },
  {
    icon: Workflow,
    color: "text-violet-400",
    message: "Workflow configuration updated",
    detail: "Restricted Zone Monitoring",
    time: "25 min ago",
  },
];

const quickActions = [
  {
    title: "Video Sources",
    description: "Manage camera connections",
    icon: Camera,
    page: "Video Sources",
    color: "text-blue-400",
    background: "bg-blue-500/10",
  },
  {
    title: "Workflow Studio",
    description: "Build detection workflows",
    icon: Workflow,
    page: "Workflow Studio",
    color: "text-violet-400",
    background: "bg-violet-500/10",
  },
  {
    title: "Live Monitoring",
    description: "Monitor camera feeds",
    icon: Video,
    page: "Live Monitoring",
    color: "text-emerald-400",
    background: "bg-emerald-500/10",
  },
  {
    title: "Event Radar",
    description: "Explore detected events",
    icon: Radar,
    page: "Event Radar",
    color: "text-orange-400",
    background: "bg-orange-500/10",
  },
];

export default function Overview({ onNavigate }: OverviewProps) {
  const onlineCameras = cameraData.filter(
    (camera) => camera.status === "Online"
  ).length;

  const offlineCameras = cameraData.filter(
    (camera) => camera.status === "Offline"
  ).length;

  return (
    <div className="min-h-full space-y-6 bg-[#090D14] p-4 text-slate-100 md:p-7">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Workspace</span>
            <span>/</span>
            <span className="text-slate-300">Overview</span>
          </div>

          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Command Center
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Monitor your cameras, workflows, detections and incidents from one place.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          <span className="text-xs font-medium text-emerald-400">
            Demo system active
          </span>
        </div>
      </div>

      {/* SYSTEM STATUS */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SystemStatus
          label="Video monitoring"
          detail="Camera monitoring interface"
          status="Operational"
          icon={<Video size={17} />}
        />
        <SystemStatus
          label="Workflow engine"
          detail="Workflow execution interface"
          status="Operational"
          icon={<Workflow size={17} />}
        />
        <SystemStatus
          label="Backend connection"
          detail="API integration pending"
          status="Not connected"
          warning
          icon={<Cpu size={17} />}
        />
      </section>

      {/* METRIC CARDS */}
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard
          title="Total cameras"
          value="24"
          subtitle={`${onlineCameras} online in demo view`}
          icon={<Camera size={19} />}
          color="text-blue-400"
          change="+2 this week"
          positive
        />

        <MetricCard
          title="Active workflows"
          value="08"
          subtitle="Configured workflows"
          icon={<Workflow size={19} />}
          color="text-violet-400"
          change="3 running"
          positive
        />

        <MetricCard
          title="Unresolved alerts"
          value="12"
          subtitle="Across monitored locations"
          icon={<ShieldAlert size={19} />}
          color="text-orange-400"
          change="+3 today"
          positive={false}
        />

        <MetricCard
          title="Events detected"
          value="1,284"
          subtitle="Today's demo activity"
          icon={<Activity size={19} />}
          color="text-emerald-400"
          change="+12.5%"
          positive
        />
      </section>

      {/* MAIN CONTENT GRID */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.85fr)]">
        {/* CAMERA STATUS */}
        <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0D131D]">
          <div className="flex items-center justify-between border-b border-white/[0.07] p-4">
            <div>
              <h2 className="text-sm font-semibold">Camera status</h2>
              <p className="mt-1 text-xs text-slate-500">
                Camera sources in the current demo view
              </p>
            </div>

            <button
              onClick={() => onNavigate("Video Sources")}
              className="flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              View all <ArrowRight size={14} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 border-b border-white/[0.06] p-4">
            <CameraCount
              label="Total shown"
              value={cameraData.length}
              color="text-slate-200"
            />
            <CameraCount
              label="Online"
              value={onlineCameras}
              color="text-emerald-400"
            />
            <CameraCount
              label="Offline"
              value={offlineCameras}
              color="text-red-400"
            />
          </div>

          <div className="divide-y divide-white/[0.05]">
            {cameraData.map((camera) => (
              <div
                key={camera.id}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.03] text-slate-400">
                    <Camera size={18} />
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-200">
                      {camera.name}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      {camera.id} · {camera.location}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <div className="text-right">
                    <p className="text-[10px] text-slate-400">
                      {camera.activity}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-600">
                      {camera.time}
                    </p>
                  </div>

                  <StatusPill
                    label={camera.status}
                    success={camera.status === "Online"}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ALERT SUMMARY */}
        <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0D131D]">
          <div className="flex items-center justify-between border-b border-white/[0.07] p-4">
            <div>
              <h2 className="text-sm font-semibold">Recent alerts</h2>
              <p className="mt-1 text-xs text-slate-500">
                Latest generated incidents
              </p>
            </div>

            <button
              onClick={() => onNavigate("Alerts & Incidents")}
              className="flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              View all <ArrowRight size={14} />
            </button>
          </div>

          <div className="divide-y divide-white/[0.05]">
            {recentAlerts.map((alert) => (
              <div key={alert.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-200">
                      {alert.title}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      {alert.source}
                    </p>
                    <p className="mt-2 text-[10px] text-slate-600">
                      {alert.id} · {alert.time}
                    </p>
                  </div>

                  <SeverityPill severity={alert.severity} />
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-white/[0.06] p-4">
            <button
              onClick={() => onNavigate("Alerts & Incidents")}
              className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] py-2.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.05]"
            >
              Open alert management
            </button>
          </div>
        </section>
      </div>

      {/* LOWER CONTENT */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* RECENT ACTIVITY */}
        <section className="rounded-xl border border-white/[0.07] bg-[#0D131D]">
          <div className="flex items-center justify-between border-b border-white/[0.07] p-4">
            <div>
              <h2 className="text-sm font-semibold">Recent activity</h2>
              <p className="mt-1 text-xs text-slate-500">
                Latest system activity in this demo
              </p>
            </div>
            <Clock3 size={17} className="text-slate-500" />
          </div>

          <div className="divide-y divide-white/[0.05]">
            {activityData.map((item, index) => {
              const Icon = item.icon;

              return (
                <div key={index} className="flex items-start gap-3 p-4">
                  <div className={`mt-0.5 rounded-lg bg-white/[0.04] p-2 ${item.color}`}>
                    <Icon size={15} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-300">
                      {item.message}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      {item.detail}
                    </p>
                  </div>

                  <span className="shrink-0 text-[10px] text-slate-600">
                    {item.time}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* QUICK ACTIONS */}
        <section className="rounded-xl border border-white/[0.07] bg-[#0D131D]">
          <div className="border-b border-white/[0.07] p-4">
            <h2 className="text-sm font-semibold">Quick access</h2>
            <p className="mt-1 text-xs text-slate-500">
              Jump directly into your workspace modules
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2">
            {quickActions.map((action) => {
              const Icon = action.icon;

              return (
                <button
                  key={action.page}
                  onClick={() => onNavigate(action.page)}
                  className="group flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-left transition hover:border-blue-500/20 hover:bg-white/[0.04]"
                >
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${action.background} ${action.color}`}>
                    <Icon size={19} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-200">
                      {action.title}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      {action.description}
                    </p>
                  </div>

                  <ArrowRight
                    size={15}
                    className="text-slate-600 transition group-hover:translate-x-1 group-hover:text-blue-400"
                  />
                </button>
              );
            })}
          </div>

          <div className="mx-4 mb-4 flex items-center gap-2 rounded-lg border border-blue-500/10 bg-blue-500/[0.04] p-3">
            <AudioWaveform size={16} className="shrink-0 text-blue-400" />
            <p className="text-[10px] leading-relaxed text-slate-400">
              Audio Intelligence is also available from your workspace navigation.
            </p>
          </div>
        </section>
      </div>

      <p className="pb-2 text-center text-[10px] text-slate-600">
        NEXUS Vision · Overview dashboard · Demo data
      </p>
    </div>
  );
}

function SystemStatus({
  label,
  detail,
  status,
  warning,
  icon,
}: {
  label: string;
  detail: string;
  status: string;
  warning?: boolean;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-[#0D131D] p-4">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
        warning
          ? "bg-amber-500/10 text-amber-400"
          : "bg-emerald-500/10 text-emerald-400"
      }`}>
        {icon}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-slate-200">{label}</p>
        <p className="mt-1 truncate text-[10px] text-slate-500">{detail}</p>
      </div>

      <span className={`shrink-0 text-[10px] font-medium ${
        warning ? "text-amber-400" : "text-emerald-400"
      }`}>
        {status}
      </span>
    </div>
  );
}

function MetricCard({
  title,
  value,
  subtitle,
  icon,
  color,
  change,
  positive,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  color: string;
  change: string;
  positive: boolean;
}) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#0D131D] p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-slate-500">{title}</p>
        <div className={`rounded-lg bg-white/[0.04] p-2 ${color}`}>
          {icon}
        </div>
      </div>

      <p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-[10px] text-slate-500">{subtitle}</p>

      <div className={`mt-4 flex items-center gap-1 text-[10px] ${
        positive ? "text-emerald-400" : "text-orange-400"
      }`}>
        {positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
        {change}
      </div>
    </div>
  );
}

function CameraCount({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div>
      <p className={`text-xl font-semibold ${color}`}>{value}</p>
      <p className="mt-1 text-[10px] text-slate-500">{label}</p>
    </div>
  );
}

function StatusPill({
  label,
  success,
}: {
  label: string;
  success: boolean;
}) {
  return (
    <span className={`shrink-0 rounded-md border px-2 py-1 text-[9px] font-medium ${
      success
        ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
        : "border-red-500/20 bg-red-500/10 text-red-400"
    }`}>
      {success ? <CheckCircle2 size={10} className="mr-1 inline" /> : <XCircle size={10} className="mr-1 inline" />}
      {label}
    </span>
  );
}

function SeverityPill({ severity }: { severity: string }) {
  const styles: Record<string, string> = {
    Critical: "border-red-500/20 bg-red-500/10 text-red-400",
    High: "border-orange-500/20 bg-orange-500/10 text-orange-400",
    Medium: "border-amber-500/20 bg-amber-500/10 text-amber-400",
    Low: "border-sky-500/20 bg-sky-500/10 text-sky-400",
  };

  return (
    <span className={`shrink-0 rounded-md border px-2 py-1 text-[9px] font-semibold ${styles[severity] ?? styles.Low}`}>
      {severity}
    </span>
  );
}
