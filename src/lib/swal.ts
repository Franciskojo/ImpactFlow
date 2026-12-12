'use client';

import Swal from 'sweetalert2';

function getThemeColors() {
  const isDark =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark');

  return {
    background: isDark ? '#0f172a' : '#ffffff',
    color: isDark ? '#f1f5f9' : '#0f172a',
    confirmButtonColor: '#4f46e5',
    cancelButtonColor: isDark ? '#334155' : '#64748b',
  };
}

export function showSuccessToast(title: string) {
  const theme = getThemeColors();
  return Swal.fire({
    toast: true,
    position: 'top-end',
    icon: 'success',
    title,
    showConfirmButton: false,
    timer: 2600,
    timerProgressBar: true,
    background: theme.background,
    color: theme.color,
  });
}

export function showInfoToast(title: string) {
  const theme = getThemeColors();
  return Swal.fire({
    toast: true,
    position: 'top-end',
    icon: 'info',
    title,
    showConfirmButton: false,
    timer: 3000,
    timerProgressBar: true,
    background: theme.background,
    color: theme.color,
  });
}

export function showErrorAlert(title: string, text?: string) {
  const theme = getThemeColors();
  return Swal.fire({
    icon: 'error',
    title,
    text,
    confirmButtonColor: theme.confirmButtonColor,
    background: theme.background,
    color: theme.color,
  });
}

export async function confirmAction(options: {
  title: string;
  text: string;
  confirmButtonText?: string;
  danger?: boolean;
}): Promise<boolean> {
  const theme = getThemeColors();
  const result = await Swal.fire({
    title: options.title,
    text: options.text,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: options.confirmButtonText ?? 'Yes, continue',
    cancelButtonText: 'Cancel',
    confirmButtonColor: options.danger ? '#e11d48' : theme.confirmButtonColor,
    cancelButtonColor: theme.cancelButtonColor,
    background: theme.background,
    color: theme.color,
    reverseButtons: true,
    focusCancel: true,
  });
  return result.isConfirmed;
}
