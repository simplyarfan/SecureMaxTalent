"use client";

import Image from "next/image";
import { useState } from "react";

interface OptimizedImageProps {
  src: string | null | undefined;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  fallback?: React.ReactNode;
  priority?: boolean;
  fill?: boolean;
  sizes?: string;
}

/**
 * OptimizedImage component using Next.js Image for automatic optimization
 * - Handles external URLs via next.config.js remotePatterns
 * - Shows fallback on error or missing src
 * - Uses blur placeholder for better UX
 */
export function OptimizedImage({
  src,
  alt,
  width,
  height,
  className = "",
  fallback,
  priority = false,
  fill = false,
  sizes,
}: OptimizedImageProps) {
  const [error, setError] = useState(false);

  // Show fallback if no src or error occurred
  if (!src || error) {
    return fallback || null;
  }

  // For fill mode
  if (fill) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        className={className}
        onError={() => setError(true)}
        priority={priority}
        sizes={sizes || "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"}
      />
    );
  }

  // For fixed dimensions
  return (
    <Image
      src={src}
      alt={alt}
      width={width || 100}
      height={height || 100}
      className={className}
      onError={() => setError(true)}
      priority={priority}
      sizes={sizes}
    />
  );
}

/**
 * Avatar component with initials fallback
 */
interface AvatarProps {
  src?: string | null;
  name: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

const sizeClasses = {
  xs: "w-6 h-6 text-[10px]",
  sm: "w-8 h-8 text-xs",
  md: "w-10 h-10 text-sm",
  lg: "w-12 h-12 text-base",
  xl: "w-16 h-16 text-lg",
};

const sizePixels = {
  xs: 24,
  sm: 32,
  md: 40,
  lg: 48,
  xl: 64,
};

export function Avatar({ src, name, size = "md", className = "" }: AvatarProps) {
  const [error, setError] = useState(false);
  const initials = name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const baseClasses = `rounded-full flex items-center justify-center font-semibold ${sizeClasses[size]} ${className}`;

  if (!src || error) {
    return (
      <div className={`bg-gradient-to-br from-primary to-primary-hover text-white ${baseClasses}`}>
        {initials || "?"}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden ${baseClasses}`}>
      <Image
        src={src}
        alt={name}
        width={sizePixels[size]}
        height={sizePixels[size]}
        className="object-cover"
        onError={() => setError(true)}
      />
    </div>
  );
}

/**
 * CompanyLogo component with building icon fallback
 */
interface CompanyLogoProps {
  src?: string | null;
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const logoSizeClasses = {
  sm: "w-8 h-8",
  md: "w-11 h-11",
  lg: "w-16 h-16",
};

const logoSizePixels = {
  sm: 32,
  md: 44,
  lg: 64,
};

export function CompanyLogo({ src, name, size = "md", className = "" }: CompanyLogoProps) {
  const [error, setError] = useState(false);
  const initial = name.charAt(0).toUpperCase();

  const baseClasses = `rounded-lg flex items-center justify-center ${logoSizeClasses[size]} ${className}`;

  if (!src || error) {
    return (
      <div className={`bg-gradient-to-br from-slate-200 to-slate-300 text-slate-600 font-bold ${baseClasses}`}>
        {initial}
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={name}
      width={logoSizePixels[size]}
      height={logoSizePixels[size]}
      className={`rounded-lg object-contain ${className}`}
      onError={() => setError(true)}
    />
  );
}
