import React from 'react';

export default function SlabLogo({ size = 36 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: 'block', flexShrink: 0 }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="slabBg" x1="24" y1="16" x2="232" y2="240" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#262B36" />
          <stop offset="100%" stopColor="#161922" />
        </linearGradient>
        <linearGradient id="notePaper" x1="60" y1="42" x2="188" y2="208" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE082" />
          <stop offset="100%" stopColor="#FBBC04" />
        </linearGradient>
      </defs>

      <rect x="16" y="16" width="224" height="224" rx="52" fill="url(#slabBg)" />
      <rect x="17.5" y="17.5" width="221" height="221" rx="50.5" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="3" />

      <path
        d="M64 56C64 47.1634 71.1634 40 80 40H156L194 78V192C194 200.837 186.837 208 178 208H80C71.1634 208 64 200.837 64 192V56Z"
        fill="url(#notePaper)"
      />
      <path d="M156 40L194 78H168C161.373 78 156 72.6274 156 66V40Z" fill="#E39A00" />

      <rect x="86" y="76" width="54" height="12" rx="6" fill="#202124" fillOpacity="0.86" />
      <rect x="86" y="106" width="84" height="9" rx="4.5" fill="#202124" fillOpacity="0.45" />
      <rect x="86" y="128" width="68" height="9" rx="4.5" fill="#202124" fillOpacity="0.45" />

      <circle cx="94" cy="162" r="10" fill="#202124" fillOpacity="0.86" />
      <path
        d="M89.5 162L92.6 165.1L98.8 158.9"
        stroke="#FFE082"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="112" y="157.5" width="38" height="9" rx="4.5" fill="#202124" fillOpacity="0.45" />

      <circle cx="192" cy="192" r="40" fill="#1C2029" stroke="#FBBC04" strokeWidth="5" />
      <path
        d="M179 187V180C179 172.82 184.82 167 192 167C199.18 167 205 172.82 205 180V187"
        stroke="#FFF8E1"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <rect x="172" y="187" width="40" height="28" rx="7" fill="#FBBC04" />
      <circle cx="192" cy="199" r="3.8" fill="#1C2029" />
      <rect x="190.4" y="201" width="3.2" height="7" rx="1.6" fill="#1C2029" />
    </svg>
  );
}
