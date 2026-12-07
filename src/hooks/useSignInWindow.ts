// src/hooks/useSignInWindow.ts
//
// THE OPENER OF THE INTRANET'S SIGN-IN WINDOW, for a piece that is inside the app (the document viewer, the tab "Heads of DSP"). Outside the app (a test) there is no window to open: `openModal` is then missing and the piece draws no button.
import { useModal } from "@/context/ModalContext";

export function useSignInWindow(): { openModal?: () => void; isModalOpen: boolean } {
  try { const m = useModal(); return { openModal: m.openModal, isModalOpen: m.isModalOpen }; } catch { return { isModalOpen: false }; }
}
