import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bike, Check, ChevronDown } from 'lucide-react';
import './CourierSelect.css';

const MENU_WIDTH = 248;
const GAP = 6;

const initials = (name = '') => {
  const words = name.trim().split(/\s+/);
  // Con dos nombres y apellido, se usa el primer nombre y el último apellido.
  return `${words[0]?.[0] || ''}${words.length > 1 ? words.at(-1)[0] : ''}`.toUpperCase();
};

/**
 * Selector de repartidor. La lista se monta en <body> porque la tabla recorta su contenido.
 */
export default function CourierSelect({ couriers, value, onSelect, disabled, label }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const listId = useId();

  const selected = couriers.find((c) => c.id === value);

  const openMenu = () => {
    setActive(Math.max(0, couriers.findIndex((c) => c.id === value)));
    setPosition(null);
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const choose = (courier) => {
    close();
    if (courier.id !== value) onSelect(courier.id);
  };

  // Abre hacia abajo, o hacia arriba si no cabe.
  useLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current.getBoundingClientRect();
    const height = menuRef.current.offsetHeight;
    const fitsBelow = trigger.bottom + GAP + height <= window.innerHeight;
    setPosition({
      top: fitsBelow ? trigger.bottom + GAP : Math.max(GAP, trigger.top - GAP - height),
      left: Math.max(GAP, Math.min(trigger.left, window.innerWidth - MENU_WIDTH - GAP)),
    });
  }, [open, couriers.length]);

  useEffect(() => {
    if (!open || !position) return;
    menuRef.current.focus({ preventScroll: true });
  }, [open, position]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => {
      if (!menuRef.current?.contains(e.target) && !triggerRef.current?.contains(e.target)) setOpen(false);
    };
    // La posición es fija: al desplazar la página o cambiar su tamaño se cierra.
    const dismiss = (e) => {
      if (!menuRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', outside);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('mousedown', outside);
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [open]);

  const onMenuKeyDown = (e) => {
    const last = couriers.length - 1;
    const moves = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
      Home: 0,
      End: last,
    };
    if (e.key in moves) {
      e.preventDefault();
      setActive(moves[e.key]);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (couriers[active]) choose(couriers[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') {
      close();
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`courier-select ${selected ? 'courier-select--assigned' : ''}`}
        onClick={() => (open ? setOpen(false) : openMenu())}
        disabled={disabled || couriers.length === 0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={selected ? `${label}. Asignado: ${selected.name}` : label}
      >
        {selected ? (
          <span className="courier-select__avatar courier-select__avatar--sm">{initials(selected.name)}</span>
        ) : (
          <Bike size={14} className="courier-select__icon" aria-hidden="true" />
        )}
        <span className="courier-select__text">
          {selected?.name || (couriers.length ? 'Asignar repartidor' : 'Sin repartidores')}
        </span>
        <ChevronDown size={14} className="courier-select__chevron" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <ul
            ref={menuRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            aria-activedescendant={`${listId}-${active}`}
            className="courier-menu"
            style={{ width: MENU_WIDTH, ...(position || { top: 0, left: 0, visibility: 'hidden' }) }}
            onKeyDown={onMenuKeyDown}
          >
            <li className="courier-menu__title" role="presentation">Repartidores</li>
            {couriers.map((courier, index) => (
              <li
                key={courier.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={courier.id === value}
                className={`courier-menu__option ${index === active ? 'courier-menu__option--active' : ''}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(courier)}
              >
                <span className="courier-select__avatar">{initials(courier.name)}</span>
                <span className="courier-menu__info">
                  <span className="courier-menu__name">{courier.name}</span>
                  {courier.phone && <span className="courier-menu__phone">{courier.phone}</span>}
                </span>
                {courier.id === value && <Check size={16} className="courier-menu__check" aria-hidden="true" />}
              </li>
            ))}
          </ul>,
          document.body
        )}
    </>
  );
}
