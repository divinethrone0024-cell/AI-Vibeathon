
import { useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import {
  Upload,
  Video,
  FileVideo,
  Trash2,
  Play,
  Clock3,
  HardDrive,
  Film,
  X,
  CheckCircle2,
  Camera,
  Plus,
  Search,
  Pencil,
  MapPin,
  Wifi,
  WifiOff,
  Wrench,
  Monitor,
  Radio,
  MoreVertical,
} from "lucide-react";

import { useVideoLibrary } from "./VideoLibraryContext";
import { getCurrentUser } from "../../auth/auth";

const MAX_SIZE = 500 * 1024 * 1024;
const ALLOWED_FORMATS = ["mp4", "mov", "webm"];

type CameraStatus = "Online" | "Offline" | "Maintenance";

type ManagedCamera = {
  id: string;
  name: string;
  cameraCode: string;
  location: string;
  streamUrl: string;
  status: CameraStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

type CameraFormData = {
  name: string;
  cameraCode: string;
  location: string;
  streamUrl: string;
  status: CameraStatus;
  notes: string;
};

const emptyCameraForm: CameraFormData = {
  name: "",
  cameraCode: "",
  location: "",
  streamUrl: "",
  status: "Offline",
  notes: "",
};

const getOrganizationId = () => {
  return getCurrentUser()?.organizationId || "unassigned";
};

const getCameraStorageKey = () => {
  return `nexus-cameras-${getOrganizationId()}`;
};

const loadCameras = (): ManagedCamera[] => {
  if (typeof window === "undefined") return [];

  try {
    const stored = localStorage.getItem(getCameraStorageKey());
    if (!stored) return [];

    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(seconds: number) {
  if (!seconds || !Number.isFinite(seconds)) return "Duration pending";

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);

  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function createId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `camera-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function StatusBadge({ status }: { status: CameraStatus }) {
  const styles = {
    Online: "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
    Offline: "border-red-500/20 bg-red-500/10 text-red-400",
    Maintenance: "border-amber-500/20 bg-amber-500/10 text-amber-400",
  };

  const icons = {
    Online: <Wifi size={12} />,
    Offline: <WifiOff size={12} />,
    Maintenance: <Wrench size={12} />,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${styles[status]}`}
    >
      {icons[status]}
      {status}
    </span>
  );
}

export default function VideoSources() {
  const {
    videos,
    selectedVideo,
    selectedVideoId,
    addVideo,
    removeVideo,
    selectVideo,
    updateDuration,
  } = useVideoLibrary();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<"cameras" | "videos">("cameras");

  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [previewPlaying, setPreviewPlaying] = useState(false);

  // Camera management
  const [cameras, setCameras] = useState<ManagedCamera[]>(loadCameras);
  const [cameraSearch, setCameraSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | CameraStatus>("All");
  const [locationFilter, setLocationFilter] = useState("All");
  const [showCameraForm, setShowCameraForm] = useState(false);
  const [editingCameraId, setEditingCameraId] = useState<string | null>(null);
  const [cameraForm, setCameraForm] = useState<CameraFormData>(emptyCameraForm);
  const [cameraError, setCameraError] = useState("");
  const [selectedCamera, setSelectedCamera] = useState<ManagedCamera | null>(null);

  const persistCameras = (updated: ManagedCamera[]) => {
    setCameras(updated);

    try {
      localStorage.setItem(getCameraStorageKey(), JSON.stringify(updated));
    } catch {
      setCameraError("Unable to save camera data in browser storage.");
    }
  };

  const locations = useMemo(() => {
    return Array.from(
      new Set(cameras.map((camera) => camera.location.trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }, [cameras]);

  const filteredCameras = useMemo(() => {
    const query = cameraSearch.trim().toLowerCase();

    return cameras.filter((camera) => {
      const matchesSearch =
        !query ||
        camera.name.toLowerCase().includes(query) ||
        camera.cameraCode.toLowerCase().includes(query) ||
        camera.location.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "All" || camera.status === statusFilter;

      const matchesLocation =
        locationFilter === "All" || camera.location === locationFilter;

      return matchesSearch && matchesStatus && matchesLocation;
    });
  }, [cameras, cameraSearch, statusFilter, locationFilter]);

  const cameraCounts = useMemo(() => {
    return {
      total: cameras.length,
      online: cameras.filter((camera) => camera.status === "Online").length,
      offline: cameras.filter((camera) => camera.status === "Offline").length,
      maintenance: cameras.filter(
        (camera) => camera.status === "Maintenance"
      ).length,
    };
  }, [cameras]);

  const openAddCamera = () => {
    setEditingCameraId(null);
    setCameraForm(emptyCameraForm);
    setCameraError("");
    setShowCameraForm(true);
  };

  const openEditCamera = (camera: ManagedCamera) => {
    setEditingCameraId(camera.id);
    setCameraForm({
      name: camera.name,
      cameraCode: camera.cameraCode,
      location: camera.location,
      streamUrl: camera.streamUrl,
      status: camera.status,
      notes: camera.notes,
    });
    setCameraError("");
    setShowCameraForm(true);
    setSelectedCamera(null);
  };

  const saveCamera = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCameraError("");

    const name = cameraForm.name.trim();
    const cameraCode = cameraForm.cameraCode.trim();
    const location = cameraForm.location.trim();

    if (!name || !cameraCode || !location) {
      setCameraError("Camera name, camera ID and location are required.");
      return;
    }

    const duplicate = cameras.some(
      (camera) =>
        camera.cameraCode.toLowerCase() === cameraCode.toLowerCase() &&
        camera.id !== editingCameraId
    );

    if (duplicate) {
      setCameraError("A camera with this ID already exists in this organization.");
      return;
    }

    const now = new Date().toISOString();

    if (editingCameraId) {
      const updated = cameras.map((camera) =>
        camera.id === editingCameraId
          ? {
              ...camera,
              name,
              cameraCode,
              location,
              streamUrl: cameraForm.streamUrl.trim(),
              status: cameraForm.status,
              notes: cameraForm.notes.trim(),
              updatedAt: now,
            }
          : camera
      );

      persistCameras(updated);
    } else {
      const newCamera: ManagedCamera = {
        id: createId(),
        name,
        cameraCode,
        location,
        streamUrl: cameraForm.streamUrl.trim(),
        status: cameraForm.status,
        notes: cameraForm.notes.trim(),
        createdAt: now,
        updatedAt: now,
      };

      persistCameras([newCamera, ...cameras]);
    }

    setShowCameraForm(false);
    setEditingCameraId(null);
    setCameraForm(emptyCameraForm);
  };

  const deleteCamera = (id: string) => {
    const camera = cameras.find((item) => item.id === id);
    if (!camera) return;

    const confirmed = window.confirm(
      `Delete camera "${camera.name}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    persistCameras(cameras.filter((item) => item.id !== id));

    if (selectedCamera?.id === id) {
      setSelectedCamera(null);
    }
  };

  const changeCameraStatus = (id: string, status: CameraStatus) => {
    const updated = cameras.map((camera) =>
      camera.id === id
        ? { ...camera, status, updatedAt: new Date().toISOString() }
        : camera
    );

    persistCameras(updated);

    if (selectedCamera?.id === id) {
      setSelectedCamera({ ...selectedCamera, status });
    }
  };

  const handleFiles = (files: FileList | File[]) => {
    setError("");

    Array.from(files).forEach((file) => {
      const extension = file.name.split(".").pop()?.toLowerCase();

      if (!extension || !ALLOWED_FORMATS.includes(extension)) {
        setError(`${file.name}: Unsupported format. Use MP4, MOV or WEBM.`);
        return;
      }

      if (file.size > MAX_SIZE) {
        setError(`${file.name}: File exceeds the 500 MB limit.`);
        return;
      }

      addVideo(file);
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);

    if (event.dataTransfer.files.length) {
      handleFiles(event.dataTransfer.files);
    }
  };

  const handleDeleteVideo = (id: string) => {
    removeVideo(id);
    setPreviewPlaying(false);
  };

  return (
    <div className="space-y-6 p-4 text-white md:p-7">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">
            <Video size={15} />
            Video Management
          </div>

          <h1 className="mt-2 text-2xl font-bold">Video Sources</h1>

          <p className="mt-1 text-sm text-slate-400">
            Manage connected cameras and upload footage for intelligence analysis.
          </p>
        </div>

        {activeTab === "cameras" ? (
          <button
            onClick={openAddCamera}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold hover:bg-blue-500"
          >
            <Plus size={15} />
            Add Camera
          </button>
        ) : (
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold hover:bg-blue-500"
          >
            <Upload size={15} />
            Upload Video
          </button>
        )}
      </div>

      {/* TABS */}
      <div className="flex gap-2 border-b border-white/10">
        <button
          onClick={() => setActiveTab("cameras")}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition ${
            activeTab === "cameras"
              ? "border-blue-500 text-blue-400"
              : "border-transparent text-slate-500 hover:text-white"
          }`}
        >
          <Camera size={15} />
          Camera Management
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">
            {cameras.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("videos")}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition ${
            activeTab === "videos"
              ? "border-blue-500 text-blue-400"
              : "border-transparent text-slate-500 hover:text-white"
          }`}
        >
          <Film size={15} />
          Video Library
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">
            {videos.length}
          </span>
        </button>
      </div>

      {activeTab === "cameras" && (
        <>
          {/* CAMERA SUMMARY */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-[#0D1522] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Total Cameras</span>
                <Camera size={17} className="text-blue-400" />
              </div>
              <p className="mt-3 text-2xl font-bold">{cameraCounts.total}</p>
              <p className="mt-1 text-[10px] text-slate-500">Registered sources</p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0D1522] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Online</span>
                <Wifi size={17} className="text-emerald-400" />
              </div>
              <p className="mt-3 text-2xl font-bold text-emerald-400">
                {cameraCounts.online}
              </p>
              <p className="mt-1 text-[10px] text-slate-500">Marked as online</p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0D1522] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Offline</span>
                <WifiOff size={17} className="text-red-400" />
              </div>
              <p className="mt-3 text-2xl font-bold text-red-400">
                {cameraCounts.offline}
              </p>
              <p className="mt-1 text-[10px] text-slate-500">Marked as offline</p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0D1522] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Maintenance</span>
                <Wrench size={17} className="text-amber-400" />
              </div>
              <p className="mt-3 text-2xl font-bold text-amber-400">
                {cameraCounts.maintenance}
              </p>
              <p className="mt-1 text-[10px] text-slate-500">Under maintenance</p>
            </div>
          </div>

          {/* CAMERA FILTERS */}
          <div className="rounded-xl border border-white/10 bg-[#0D1522] p-4">
            <div className="flex flex-col gap-3 lg:flex-row">
              <div className="relative flex-1">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                />
                <input
                  value={cameraSearch}
                  onChange={(event) => setCameraSearch(event.target.value)}
                  placeholder="Search camera name, ID or location..."
                  className="w-full rounded-lg border border-white/10 bg-[#080F19] py-2.5 pl-9 pr-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500/50"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value as "All" | CameraStatus)
                }
                className="rounded-lg border border-white/10 bg-[#080F19] px-3 py-2.5 text-xs text-slate-300 outline-none focus:border-blue-500/50"
              >
                <option value="All">All statuses</option>
                <option value="Online">Online</option>
                <option value="Offline">Offline</option>
                <option value="Maintenance">Maintenance</option>
              </select>

              <select
                value={locationFilter}
                onChange={(event) => setLocationFilter(event.target.value)}
                className="rounded-lg border border-white/10 bg-[#080F19] px-3 py-2.5 text-xs text-slate-300 outline-none focus:border-blue-500/50"
              >
                <option value="All">All locations</option>
                {locations.map((location) => (
                  <option key={location} value={location}>
                    {location}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
              <span>
                Showing {filteredCameras.length} of {cameras.length} cameras
              </span>
              <button
                onClick={() => {
                  setCameraSearch("");
                  setStatusFilter("All");
                  setLocationFilter("All");
                }}
                className="text-blue-400 hover:text-blue-300"
              >
                Clear filters
              </button>
            </div>
          </div>

          {/* CAMERA FORM */}
          {showCameraForm && (
            <div className="rounded-xl border border-blue-500/30 bg-[#0D1522] p-5">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">
                    {editingCameraId ? "Edit Camera" : "Register New Camera"}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Enter the camera details for this organization.
                  </p>
                </div>

                <button
                  onClick={() => setShowCameraForm(false)}
                  className="text-slate-500 hover:text-white"
                  title="Close form"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={saveCamera} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs text-slate-400">
                      Camera Name *
                    </label>
                    <input
                      required
                      value={cameraForm.name}
                      onChange={(event) =>
                        setCameraForm({ ...cameraForm, name: event.target.value })
                      }
                      placeholder="e.g. Main Gate Camera"
                      className="w-full rounded-lg border border-white/10 bg-[#080F19] px-3 py-2.5 text-xs outline-none focus:border-blue-500/50"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs text-slate-400">
                      Camera ID *
                    </label>
                    <input
                      required
                      value={cameraForm.cameraCode}
                      onChange={(event) =>
                        setCameraForm({
                          ...cameraForm,
                          cameraCode: event.target.value,
                        })
                      }
                      placeholder="e.g. CAM-001"
                      className="w-full rounded-lg border border-white/10 bg-[#080F19] px-3 py-2.5 text-xs outline-none focus:border-blue-500/50"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs text-slate-400">
                      Location *
                    </label>
                    <input
                      required
                      value={cameraForm.location}
                      onChange={(event) =>
                        setCameraForm({
                          ...cameraForm,
                          location: event.target.value,
                        })
                      }
                      placeholder="e.g. Main Entrance"
                      className="w-full rounded-lg border border-white/10 bg-[#080F19] px-3 py-2.5 text-xs outline-none focus:border-blue-500/50"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs text-slate-400">
                      Camera Status
                    </label>
                    <select
                      value={cameraForm.status}
                      onChange={(event) =>
                        setCameraForm({
                          ...cameraForm,
                          status: event.target.value as CameraStatus,
                        })
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#080F19] px-3 py-2.5 text-xs outline-none focus:border-blue-500/50"
                    >
                      <option value="Online">Online</option>
                      <option value="Offline">Offline</option>
                      <option value="Maintenance">Maintenance</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1.5 block text-xs text-slate-400">
                      Stream URL
                    </label>
                    <input
                      value={cameraForm.streamUrl}
                      onChange={(event) =>
                        setCameraForm({
                          ...cameraForm,
                          streamUrl: event.target.value,
                        })
                      }
                      placeholder="RTSP / HTTP stream URL (optional)"
                      className="w-full rounded-lg border border-white/10 bg-[#080F19] px-3 py-2.5 text-xs outline-none focus:border-blue-500/50"
                    />
                    <p className="mt-1.5 text-[10px] text-slate-600">
                      Stored as camera metadata. Live stream playback requires backend/stream integration.
                    </p>
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1.5 block text-xs text-slate-400">
                      Notes
                    </label>
                    <textarea
                      rows={3}
                      value={cameraForm.notes}
                      onChange={(event) =>
                        setCameraForm({
                          ...cameraForm,
                          notes: event.target.value,
                        })
                      }
                      placeholder="Add camera description or installation notes..."
                      className="w-full resize-none rounded-lg border border-white/10 bg-[#080F19] px-3 py-2.5 text-xs outline-none focus:border-blue-500/50"
                    />
                  </div>
                </div>

                {cameraError && (
                  <p className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300">
                    {cameraError}
                  </p>
                )}

                <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowCameraForm(false)}
                    className="rounded-lg border border-white/10 px-4 py-2 text-xs text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold hover:bg-blue-500"
                  >
                    <CheckCircle2 size={14} />
                    {editingCameraId ? "Save Changes" : "Register Camera"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* CAMERA LIST */}
          {filteredCameras.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#0D1522] p-10 text-center">
              <Camera size={32} className="mx-auto text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-300">
                {cameras.length === 0
                  ? "No cameras registered"
                  : "No cameras match your filters"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {cameras.length === 0
                  ? "Register your first camera to start managing video sources."
                  : "Try changing your search or filter settings."}
              </p>

              {cameras.length === 0 && (
                <button
                  onClick={openAddCamera}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold hover:bg-blue-500"
                >
                  <Plus size={14} />
                  Add First Camera
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredCameras.map((camera) => (
                <div
                  key={camera.id}
                  className="overflow-hidden rounded-xl border border-white/10 bg-[#0D1522] transition hover:border-blue-500/30"
                >
                  <div className="relative flex aspect-[16/8] items-center justify-center bg-gradient-to-br from-[#111E30] to-[#080D16]">
                    <div className="flex flex-col items-center gap-2 text-slate-600">
                      <Monitor size={36} strokeWidth={1.2} />
                      <span className="text-[10px] uppercase tracking-widest">
                        Camera Source
                      </span>
                    </div>

                    <div className="absolute left-3 top-3">
                      <StatusBadge status={camera.status} />
                    </div>

                    <span className="absolute bottom-3 right-3 rounded bg-black/50 px-2 py-1 text-[10px] text-slate-300">
                      {camera.cameraCode}
                    </span>
                  </div>

                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold">
                          {camera.name}
                        </h3>
                        <p className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500">
                          <MapPin size={11} />
                          <span className="truncate">{camera.location}</span>
                        </p>
                      </div>

                      <button
                        onClick={() => setSelectedCamera(camera)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-white"
                        title="View camera details"
                      >
                        <MoreVertical size={16} />
                      </button>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3">
                      <span className="text-[10px] text-slate-500">
                        Updated {new Date(camera.updatedAt).toLocaleDateString()}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => openEditCamera(camera)}
                          className="rounded-lg border border-white/10 p-2 text-slate-400 hover:border-blue-500/30 hover:text-blue-400"
                          title="Edit camera"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          onClick={() => deleteCamera(camera.id)}
                          className="rounded-lg border border-white/10 p-2 text-slate-400 hover:border-red-500/30 hover:text-red-400"
                          title="Delete camera"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3">
                      <label className="mb-1.5 block text-[10px] text-slate-500">
                        Update status
                      </label>
                      <select
                        value={camera.status}
                        onChange={(event) =>
                          changeCameraStatus(
                            camera.id,
                            event.target.value as CameraStatus
                          )
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#080F19] px-3 py-2 text-[10px] text-slate-300 outline-none focus:border-blue-500/50"
                      >
                        <option value="Online">Online</option>
                        <option value="Offline">Offline</option>
                        <option value="Maintenance">Maintenance</option>
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* CAMERA DETAILS */}
          {selectedCamera && (
            <div className="rounded-xl border border-blue-500/20 bg-[#0D1522] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-blue-400">
                    <Radio size={14} />
                    CAMERA DETAILS
                  </div>
                  <h2 className="mt-2 text-lg font-semibold">
                    {selectedCamera.name}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {selectedCamera.cameraCode}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedCamera(null)}
                  className="text-slate-500 hover:text-white"
                  title="Close details"
                >
                  <X size={17} />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg bg-[#080F19] p-3">
                  <p className="text-[10px] text-slate-500">Location</p>
                  <p className="mt-1 text-xs font-medium text-slate-200">
                    {selectedCamera.location}
                  </p>
                </div>

                <div className="rounded-lg bg-[#080F19] p-3">
                  <p className="text-[10px] text-slate-500">Current Status</p>
                  <div className="mt-2">
                    <StatusBadge status={selectedCamera.status} />
                  </div>
                </div>

                <div className="rounded-lg bg-[#080F19] p-3 sm:col-span-2">
                  <p className="text-[10px] text-slate-500">Stream URL</p>
                  <p className="mt-1 break-all text-xs text-slate-300">
                    {selectedCamera.streamUrl || "No stream URL configured"}
                  </p>
                </div>

                <div className="rounded-lg bg-[#080F19] p-3 sm:col-span-2">
                  <p className="text-[10px] text-slate-500">Notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-slate-300">
                    {selectedCamera.notes || "No notes added"}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  onClick={() => openEditCamera(selectedCamera)}
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold hover:bg-blue-500"
                >
                  <Pencil size={13} />
                  Edit Camera
                </button>
              </div>
            </div>
          )}

          <p className="text-[10px] text-slate-600">
            Camera records are stored locally in this browser and scoped to the signed-in organization.
            Real camera connectivity and live streaming require backend integration.
          </p>
        </>
      )}

      {activeTab === "videos" && (
        <>
          {/* VIDEO SUMMARY */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-[#0D1522] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Total Videos</span>
                <Film size={17} className="text-blue-400" />
              </div>
              <p className="mt-3 text-2xl font-bold">{videos.length}</p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0D1522] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Total Storage</span>
                <HardDrive size={17} className="text-purple-400" />
              </div>
              <p className="mt-3 text-2xl font-bold">
                {formatSize(videos.reduce((sum, video) => sum + video.size, 0))}
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0D1522] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Active Selection</span>
                <CheckCircle2 size={17} className="text-emerald-400" />
              </div>
              <p className="mt-3 text-2xl font-bold">
                {selectedVideo ? "1" : "0"}
              </p>
            </div>
          </div>

          {/* UPLOAD AREA */}
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(event) => {
              if (
                !event.currentTarget.contains(
                  event.relatedTarget as Node | null
                )
              ) {
                setDragging(false);
              }
            }}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition md:p-12 ${
              dragging
                ? "border-blue-400 bg-blue-500/10"
                : "border-white/10 bg-[#0D1522] hover:border-blue-500/40"
            }`}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-400">
              <Upload size={26} />
            </div>

            <h3 className="mt-5 text-base font-semibold">
              Drag and drop video files here
            </h3>

            <p className="mt-2 text-xs text-slate-500">
              or click to browse files from your device
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {["MP4", "MOV", "WEBM"].map((format) => (
                <span
                  key={format}
                  className="rounded-md border border-white/10 bg-white/[0.03] px-3 py-1 text-[10px] text-slate-400"
                >
                  {format}
                </span>
              ))}
            </div>

            <p className="mt-4 text-[10px] text-slate-600">
              Maximum file size: 500 MB
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm"
              multiple
              className="hidden"
              onClick={(event) => event.stopPropagation()}
              onChange={(event) => {
                if (event.target.files) handleFiles(event.target.files);
              }}
            />
          </div>

          {error && (
            <div className="flex items-start justify-between gap-3 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300">
              <span>{error}</span>
              <button onClick={() => setError("")} title="Dismiss error">
                <X size={15} />
              </button>
            </div>
          )}

          {/* VIDEO LIBRARY */}
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Video Library</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {videos.length} video{videos.length === 1 ? "" : "s"} available
                </p>
              </div>
            </div>

            {videos.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#0D1522] p-10 text-center">
                <FileVideo size={30} className="mx-auto text-slate-600" />
                <p className="mt-3 text-sm font-medium text-slate-300">
                  No videos uploaded yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Upload your first video to begin analysis.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {videos.map((video) => (
                  <div
                    key={video.id}
                    className={`overflow-hidden rounded-xl border transition ${
                      selectedVideoId === video.id
                        ? "border-blue-500/50 bg-blue-500/[0.04]"
                        : "border-white/10 bg-[#0D1522]"
                    }`}
                  >
                    <div className="relative aspect-video bg-black">
                      <video
                        src={video.url}
                        className="h-full w-full object-contain"
                        preload="metadata"
                        onLoadedMetadata={(event) => {
                          const actualDuration = event.currentTarget.duration;
                          if (Number.isFinite(actualDuration)) {
                            updateDuration(video.id, actualDuration);
                          }
                        }}
                      />

                      {selectedVideoId === video.id && (
                        <span className="absolute left-3 top-3 rounded-md bg-blue-500 px-2 py-1 text-[9px] font-bold text-white">
                          SELECTED
                        </span>
                      )}

                      <span className="absolute bottom-3 right-3 rounded bg-black/70 px-2 py-1 text-[10px]">
                        {formatDuration(video.duration)}
                      </span>
                    </div>

                    <div className="p-4">
                      <h3 className="truncate text-sm font-semibold">
                        {video.name}
                      </h3>

                      <div className="mt-3 flex items-center justify-between text-[10px] text-slate-500">
                        <span>{video.format}</span>
                        <span>{formatSize(video.size)}</span>
                      </div>

                      <div className="mt-4 flex gap-2">
                        <button
                          onClick={() => {
                            selectVideo(video.id);
                            setPreviewPlaying(false);
                          }}
                          className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600/15 px-3 py-2 text-xs font-semibold text-blue-400 hover:bg-blue-600/25"
                        >
                          <Play size={13} />
                          Select Video
                        </button>

                        <button
                          onClick={() => handleDeleteVideo(video.id)}
                          className="rounded-lg border border-white/10 px-3 py-2 text-slate-400 hover:border-red-500/30 hover:text-red-400"
                          title="Delete video"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SELECTED VIDEO PREVIEW */}
          {selectedVideo && (
            <div className="rounded-xl border border-white/10 bg-[#0D1522] p-4">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">
                    Selected Video Preview
                  </h3>
                  <p className="mt-1 truncate text-xs text-slate-500">
                    {selectedVideo.name}
                  </p>
                </div>
                <button
                  onClick={() => selectVideo(null)}
                  className="text-slate-500 hover:text-white"
                  title="Clear selection"
                >
                  <X size={17} />
                </button>
              </div>

              <video
                key={selectedVideo.id}
                src={selectedVideo.url}
                controls
                className="max-h-[450px] w-full rounded-lg bg-black"
                onPlay={() => setPreviewPlaying(true)}
                onPause={() => setPreviewPlaying(false)}
                onLoadedMetadata={(event) => {
                  const actualDuration = event.currentTarget.duration;
                  if (Number.isFinite(actualDuration)) {
                    updateDuration(selectedVideo.id, actualDuration);
                  }
                }}
              />

              <div className="mt-3 flex flex-wrap items-center gap-4 text-[10px] text-slate-500">
                <span className="flex items-center gap-1.5">
                  <Clock3 size={12} />
                  {formatDuration(selectedVideo.duration)}
                </span>
                <span className="flex items-center gap-1.5">
                  <HardDrive size={12} />
                  {formatSize(selectedVideo.size)}
                </span>
                <span className="flex items-center gap-1.5">
                  <Video size={12} />
                  {selectedVideo.format}
                </span>
                {previewPlaying && (
                  <span className="text-emerald-400">Preview playing</span>
                )}
              </div>
            </div>
          )}

          <p className="text-[10px] text-slate-600">
            Video storage and persistence are handled by your Video Library context.
          </p>
        </>
      )}
    </div>
  );
}
