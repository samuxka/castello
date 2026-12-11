export function BrandSignature({ variant = 'blue', width = 145 }: {
  variant?: 'blue' | 'white';
  width?: number;
}) {
  return <img className="brand-signature" src={`/brand/castelo-logo-${variant}.webp`}
    alt="Castelo" width={width} height={Math.round(width * 311 / 1506)} />;
}
