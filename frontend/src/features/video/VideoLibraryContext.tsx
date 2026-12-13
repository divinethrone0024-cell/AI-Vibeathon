
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { getCurrentUser } from "../../auth/auth";
import type { VideoAsset } from "./video.types";

interface VideoLibraryContextType {
  videos: VideoAsset[];
  selectedVideoId: string | null;
  selectedVideo: VideoAsset | null;
  addVideo: (file: File) => void;
  removeVideo: (id: string) => void;
  selectVideo: (id: string | null) => void;
  updateDuration: (id: string, duration: number) => void;
}

interface StoredVideo extends Omit<VideoAsset, "url"> {
  organizationId: string;
}

const DATABASE_NAME = "nexus-video-library";
const DATABASE_VERSION = 1;
const STORE_NAME = "videos";

const VideoLibraryContext =
  createContext<VideoLibraryContextType | undefined>(undefined);

function notifyVideoLibraryChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("nexus-video-library-change"));
  }
}

function getDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not supported by this browser."));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, {
          keyPath: "id",
        });

        store.createIndex("organizationId", "organizationId", {
          unique: false,
        });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Unable to open video database."));
  });
}

function toStoredVideo(
  video: VideoAsset,
  organizationId: string
): StoredVideo {
  return {
    id: video.id,
    name: video.name,
    file: video.file,
    size: video.size,
    format: video.format,
    duration: video.duration,
    createdAt: video.createdAt,
    organizationId,
  };
}

function restoreVideo(record: StoredVideo): VideoAsset {
  return {
    id: record.id,
    name: record.name,
    file: record.file,
    url: URL.createObjectURL(record.file),
    size: record.size,
    format: record.format,
    duration: record.duration,
    createdAt: record.createdAt,
  };
}

async function getOrganizationVideos(
  organizationId: string
): Promise<StoredVideo[]> {
  const database = await getDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const index = store.index("organizationId");
    const request = index.getAll(IDBKeyRange.only(organizationId));

    request.onsuccess = () => resolve(request.result as StoredVideo[]);
    request.onerror = () =>
      reject(request.error ?? new Error("Unable to load videos."));

    transaction.oncomplete = () => database.close();
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Unable to read video library."));
    };
  });
}

async function saveVideo(
  video: VideoAsset,
  organizationId: string
): Promise<void> {
  const database = await getDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");

    transaction.objectStore(STORE_NAME).put(
      toStoredVideo(video, organizationId)
    );

    transaction.oncomplete = () => {
      database.close();
      resolve();
    };

    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Unable to save video."));
    };

    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Video save was cancelled."));
    };
  });
}

async function deleteStoredVideo(id: string): Promise<void> {
  const database = await getDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");

    transaction.objectStore(STORE_NAME).delete(id);

    transaction.oncomplete = () => {
      database.close();
      resolve();
    };

    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Unable to delete video."));
    };

    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Video deletion was cancelled."));
    };
  });
}

export function VideoLibraryProvider({
  children,
}: {
  children: ReactNode;
}) {
  const currentUser = getCurrentUser();

  const organizationId =
    currentUser?.organizationId ?? "unassigned";

  const [videos, setVideos] = useState<VideoAsset[]>([]);
  const [selectedVideoId, setSelectedVideoId] =
    useState<string | null>(null);

  const videosRef = useRef<VideoAsset[]>([]);
  const organizationIdRef = useRef(organizationId);

  videosRef.current = videos;
  organizationIdRef.current = organizationId;

  const selectedVideo =
    videos.find((video) => video.id === selectedVideoId) ?? null;

  const selectionStorageKey =
    `nexus_video_selected_${organizationId}`;

  useEffect(() => {
    let cancelled = false;

    setVideos([]);
    setSelectedVideoId(null);

    const loadLibrary = async () => {
      try {
        const storedVideos = await getOrganizationVideos(organizationId);

        if (cancelled) return;

        const restoredVideos = storedVideos.map(restoreVideo);

        setVideos(restoredVideos);

        const savedSelection = localStorage.getItem(
          `nexus_video_selected_${organizationId}`
        );

        const selectionExists = restoredVideos.some(
          (video) => video.id === savedSelection
        );

        setSelectedVideoId(
          selectionExists ? savedSelection : null
        );
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load organization video library:", error);
          setVideos([]);
          setSelectedVideoId(null);
        }
      }
    };

    loadLibrary();

    return () => {
      cancelled = true;

      videosRef.current.forEach((video) => {
        URL.revokeObjectURL(video.url);
      });
    };
  }, [organizationId]);

  const addVideo = (file: File) => {
    const targetOrganization = organizationId;

    const newVideo: VideoAsset = {
      id: crypto.randomUUID(),
      name: file.name,
      file,
      url: "",
      size: file.size,
      format: file.name.split(".").pop()?.toUpperCase() || "VIDEO",
      duration: 0,
      createdAt: Date.now(),
    };

    const persistVideo = async () => {
      try {
        await saveVideo(newVideo, targetOrganization);

        if (organizationIdRef.current !== targetOrganization) return;

        const videoWithUrl: VideoAsset = {
          ...newVideo,
          url: URL.createObjectURL(file),
        };

        setVideos((previous) => [...previous, videoWithUrl]);
        setSelectedVideoId(videoWithUrl.id);

        localStorage.setItem(
          `nexus_video_selected_${targetOrganization}`,
          videoWithUrl.id
        );

        // Refresh organization dashboard metrics after upload.
        notifyVideoLibraryChange();
      } catch (error) {
        console.error("Failed to save uploaded video:", error);
      }
    };

    void persistVideo();
  };

  const removeVideo = (id: string) => {
    const targetOrganization = organizationId;
    const video = videosRef.current.find((item) => item.id === id);

    if (!video) return;

    URL.revokeObjectURL(video.url);

    setVideos((previous) =>
      previous.filter((item) => item.id !== id)
    );

    if (selectedVideoId === id) {
      setSelectedVideoId(null);
      localStorage.removeItem(
        `nexus_video_selected_${targetOrganization}`
      );
    }

    const deleteVideo = async () => {
      try {
        await deleteStoredVideo(id);

        // Refresh organization dashboard metrics after deletion.
        if (organizationIdRef.current === targetOrganization) {
          notifyVideoLibraryChange();
        }
      } catch (error) {
        console.error("Failed to delete stored video:", error);
      }
    };

    void deleteVideo();
  };

  const selectVideo = (id: string | null) => {
    if (
      id !== null &&
      !videosRef.current.some((video) => video.id === id)
    ) {
      return;
    }

    setSelectedVideoId(id);

    if (id) {
      localStorage.setItem(selectionStorageKey, id);
    } else {
      localStorage.removeItem(selectionStorageKey);
    }
  };

  const updateDuration = (id: string, duration: number) => {
    if (!Number.isFinite(duration) || duration < 0) return;

    const existingVideo = videosRef.current.find(
      (video) => video.id === id
    );

    if (!existingVideo) return;

    const updatedVideo = {
      ...existingVideo,
      duration,
    };

    setVideos((previous) =>
      previous.map((video) =>
        video.id === id ? updatedVideo : video
      )
    );

    const targetOrganization = organizationId;

    const persistDuration = async () => {
      try {
        await saveVideo(updatedVideo, targetOrganization);

        if (organizationIdRef.current === targetOrganization) {
          // Notify listeners after the updated metadata is saved.
          notifyVideoLibraryChange();
        }
      } catch (error) {
        console.error("Failed to update video duration:", error);
      }
    };

    void persistDuration();
  };

  return (
    <VideoLibraryContext.Provider
      value={{
        videos,
        selectedVideoId,
        selectedVideo,
        addVideo,
        removeVideo,
        selectVideo,
        updateDuration,
      }}
    >
      {children}
    </VideoLibraryContext.Provider>
  );
}

export function useVideoLibrary() {
  const context = useContext(VideoLibraryContext);

  if (!context) {
    throw new Error(
      "useVideoLibrary must be used inside VideoLibraryProvider"
    );
  }

  return context;
}
