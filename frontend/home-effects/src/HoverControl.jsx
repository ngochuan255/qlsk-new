import { forwardRef } from 'react';
import './hover-control.css';

// Two visual faces share one accessible label, matching the PillNav fill/roll motion.
export const HoverControl = forwardRef(function HoverControl({
  as: Component = 'button', children, className = '', type, ...props
}, ref) {
  return <Component ref={ref} type={Component === 'button' ? (type || 'button') : type}
    className={`hover-control ${className}`} {...props}>
    <span className="hover-control__fill" aria-hidden="true" />
    <span className="hover-control__faces">
      <span className="hover-control__face">{children}</span>
      <span className="hover-control__face hover-control__face--alt" aria-hidden="true">{children}</span>
    </span>
  </Component>;
});
