/* eslint-disable @next/next/no-img-element -- previews are local object / data URLs */
// On-screen preview of the round seal printed on invoices (the PDF draws the same design).
export function SealPreview({ top, bottom, color, sig, name }: { top: string; bottom: string; color: string; sig: string | null; name: string }) {
  return (
    <div className="relative w-[150px] h-[150px]">
      <svg viewBox="0 0 120 120" className="absolute inset-0" aria-hidden>
        <defs>
          <path id="sealTop" d="M 18 60 A 42 42 0 0 1 102 60" />
          <path id="sealBot" d="M 14 60 A 46 46 0 0 0 106 60" />
        </defs>
        <g fill="none" stroke={color} opacity=".9"><circle cx="60" cy="60" r="56" strokeWidth="2" /><circle cx="60" cy="60" r="52" strokeWidth=".6" /><circle cx="60" cy="60" r="38" strokeWidth="1" /></g>
        <text fill={color} fontSize="8.6" fontWeight="600" letterSpacing="1"><textPath href="#sealTop" startOffset="50%" textAnchor="middle">{top.toUpperCase()}</textPath></text>
        <text fill={color} fontSize="8.6" fontWeight="600" letterSpacing="1"><textPath href="#sealBot" startOffset="50%" textAnchor="middle">{bottom.toUpperCase()}</textPath></text>
        <text x="5" y="63" fill={color} fontSize="8">★</text><text x="108" y="63" fill={color} fontSize="8">★</text>
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        {sig ? <img src={sig} alt="Signature" className="max-w-[100px] max-h-[48px] object-contain" />
          : <span className="text-[22px] text-[#0d1440] -rotate-[8deg]" style={{ fontFamily: '"Great Vibes", cursive' }}>{name}</span>}
      </div>
    </div>
  );
}
