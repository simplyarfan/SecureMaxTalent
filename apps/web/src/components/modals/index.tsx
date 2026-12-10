"use client";

/**
 * Dynamic Modal Imports
 *
 * Use dynamic imports for modals to reduce initial bundle size.
 * Modals are only loaded when they're actually opened.
 *
 * Usage:
 * import { AddCandidateModal, TaskCreateModal } from '@/components/modals';
 *
 * // Or for more control:
 * import { DynamicAddCandidateModal } from '@/components/modals';
 *
 * <DynamicAddCandidateModal
 *   isOpen={showModal}
 *   onClose={() => setShowModal(false)}
 *   loading={<LoadingSpinner />}
 * />
 */

import dynamic from "next/dynamic";
import { ComponentType, Suspense } from "react";

// ============================================
// Loading Fallback
// ============================================

const ModalLoadingFallback = () => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 backdrop-blur-[2px]">
    <div className="bg-white rounded-lg p-8 shadow-modal">
      <div className="flex items-center gap-3">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-ink">Loading...</span>
      </div>
    </div>
  </div>
);

// ============================================
// Dynamic Imports with Loading States
// ============================================

/**
 * Dynamic import for AddCandidateModal
 * Only loads when modal is opened
 */
export const DynamicAddCandidateModal = dynamic(
  () => import("./AddCandidateModal"),
  {
    loading: ModalLoadingFallback,
    ssr: false,
  }
);

/**
 * Dynamic import for EditCandidateModal
 */
export const DynamicEditCandidateModal = dynamic(
  () => import("./EditCandidateModal"),
  {
    loading: ModalLoadingFallback,
    ssr: false,
  }
);

// ============================================
// Lazy Load Wrapper
// ============================================

interface LazyModalProps<T> {
  isOpen: boolean;
  component: ComponentType<T>;
  props: T;
  loadingFallback?: React.ReactNode;
}

// ============================================
// Re-exports for convenience
// ============================================

// Direct imports (for cases where you want immediate loading)
export { default as AddCandidateModal } from "./AddCandidateModal";
export { default as AddExistingCandidateModal } from "./AddExistingCandidateModal";
export { default as SuccessModal } from "./SuccessModal";
export { TaskCreateModal } from "./TaskCreateModal";
export { default as EditCandidateModal } from "./EditCandidateModal";
