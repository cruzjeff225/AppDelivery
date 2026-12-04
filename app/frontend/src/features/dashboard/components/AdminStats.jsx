import { useEffect, useState } from 'react';
import { DollarSign, ShoppingBag, Receipt, PackageCheck, TrendingUp } from 'lucide-react';
import { getOrderStats } from '../../orders/order.service';

const money = (n) => `$${Number(n || 0).toFixed(2)}`;

// Construye las etiquetas de los últimos 7 días (incluye días sin ventas en 0).
const lastSevenDays = (salesByDay) => {
  const byDay = Object.fromEntries((salesByDay || []).map((d) => [d.day, d]));
  const out = [];
  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const key = date.toISOString().slice(0, 10);
    const found = byDay[key];
    out.push({
      key,
      label: date.toLocaleDateString('es-SV', { weekday: 'short' }),
      revenue: found ? Number(found.revenue) : 0,
      orders: found ? found.orders : 0,
    });
  }
  return out;
};

function KpiCard({ icon: Icon, color, bg, value, label }) {
  return (
    <div className="ref-metric-card">
      <div>
        <div className="ref-metric-card__icon-box" style={{ backgroundColor: bg, color }}>
          <Icon size={20} />
        </div>
        <div className="ref-metric-card__number">{value}</div>
        <div className="ref-metric-card__label">{label}</div>
      </div>
    </div>
  );
}

function SalesChart({ days }) {
  const max = Math.max(1, ...days.map((d) => d.revenue));
  const W = 500;
  const H = 150;
  const gap = 14;
  const barW = (W - gap * (days.length - 1)) / days.length;
  return (
    <div style={{ width: '100%' }}>
      <svg viewBox={`0 0 ${W} ${H + 24}`} style={{ width: '100%', height: '200px' }} role="img" aria-label="Ventas de los últimos 7 días">
        {days.map((d, i) => {
          const h = Math.round((d.revenue / max) * H);
          const x = i * (barW + gap);
          const y = H - h;
          return (
            <g key={d.key}>
              <rect x={x} y={y} width={barW} height={h} rx="6" fill="#10b981" opacity={d.revenue ? 0.9 : 0.25} />
              <text x={x + barW / 2} y={H + 16} textAnchor="middle" fontSize="11" fill="#94a3b8">{d.label}</text>
              {d.revenue > 0 && (
                <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize="10" fill="#059669" fontWeight="700">
                  {money(d.revenue)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function AdminStats() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    getOrderStats()
      .then((data) => active && setStats(data))
      .catch(() => active && setError(true));
    return () => { active = false; };
  }, []);

  if (error) {
    return (
      <div className="ref-metric-card" style={{ marginBottom: '24px' }}>
        <div className="ref-metric-card__label">No se pudieron cargar las métricas de ventas.</div>
      </div>
    );
  }

  const t = stats?.totals;
  const days = lastSevenDays(stats?.salesByDay);
  const topProducts = stats?.topProducts || [];

  return (
    <>
      <div className="reference-metrics-grid">
        <KpiCard icon={DollarSign} color="#10b981" bg="#ecfdf5" label="Ingresos (sin cancelados)" value={stats ? money(t.revenue) : '…'} />
        <KpiCard icon={ShoppingBag} color="#0284c7" bg="#f0f9ff" label="Pedidos" value={stats ? t.orders : '…'} />
        <KpiCard icon={Receipt} color="#6366f1" bg="#eef2ff" label="Ticket promedio" value={stats ? money(t.avgTicket) : '…'} />
        <KpiCard icon={PackageCheck} color="#d97706" bg="#fffbeb" label="Entregados" value={stats ? t.delivered : '…'} />
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '24px',
          marginBottom: '32px',
        }}
      >
        <div style={{ backgroundColor: '#fff', borderRadius: '18px', padding: '24px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>Ventas diarias</h3>
            <span style={{ fontSize: '0.725rem', fontWeight: 600, backgroundColor: '#f1f5f9', padding: '4px 12px', borderRadius: '999px', color: '#64748b' }}>
              Últimos 7 días
            </span>
          </div>
          {stats ? <SalesChart days={days} /> : <div style={{ color: '#94a3b8' }}>Cargando…</div>}
        </div>

        <div style={{ backgroundColor: '#fff', borderRadius: '18px', padding: '24px', border: '1px solid #e2e8f0' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <TrendingUp size={18} color="#10b981" /> Productos más vendidos
          </h3>
          {!stats ? (
            <div style={{ color: '#94a3b8' }}>Cargando…</div>
          ) : topProducts.length === 0 ? (
            <div style={{ color: '#94a3b8', fontSize: '0.875rem' }}>Aún no hay ventas registradas.</div>
          ) : (
            <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {topProducts.map((p, i) => (
                <li key={p.product_name} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{ width: '24px', height: '24px', borderRadius: '8px', backgroundColor: '#ecfdf5', color: '#059669', fontWeight: 700, fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {i + 1}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.product_name}</div>
                    <div style={{ color: '#64748b', fontSize: '0.75rem' }}>{p.units} vendidos · {money(p.revenue)}</div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </>
  );
}
