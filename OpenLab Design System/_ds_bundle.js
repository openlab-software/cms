/* @ds-bundle: {"format":4,"namespace":"OpenLabDesignSystem_6a83ff","components":[{"name":"Badge","sourcePath":"components/feedback/Badge.jsx"},{"name":"Tag","sourcePath":"components/feedback/Tag.jsx"},{"name":"Toast","sourcePath":"components/feedback/Toast.jsx"},{"name":"Tooltip","sourcePath":"components/feedback/Tooltip.jsx"},{"name":"Button","sourcePath":"components/forms/Button.jsx"},{"name":"Checkbox","sourcePath":"components/forms/Checkbox.jsx"},{"name":"IconButton","sourcePath":"components/forms/IconButton.jsx"},{"name":"Input","sourcePath":"components/forms/Input.jsx"},{"name":"Radio","sourcePath":"components/forms/Radio.jsx"},{"name":"Select","sourcePath":"components/forms/Select.jsx"},{"name":"Switch","sourcePath":"components/forms/Switch.jsx"},{"name":"Card","sourcePath":"components/surfaces/Card.jsx"},{"name":"Dialog","sourcePath":"components/surfaces/Dialog.jsx"},{"name":"Tabs","sourcePath":"components/surfaces/Tabs.jsx"}],"sourceHashes":{"components/feedback/Badge.jsx":"18975ba6b69f","components/feedback/Tag.jsx":"6b5f51fa99a5","components/feedback/Toast.jsx":"5e127bdb9d11","components/feedback/Tooltip.jsx":"3ea264ed25a1","components/forms/Button.jsx":"548950fb7881","components/forms/Checkbox.jsx":"74238e3e38e3","components/forms/IconButton.jsx":"24c6890e3a25","components/forms/Input.jsx":"06def27d5c71","components/forms/Radio.jsx":"100736c662e6","components/forms/Select.jsx":"82accefd1531","components/forms/Switch.jsx":"0a13dd0b505c","components/surfaces/Card.jsx":"0c124ab8de62","components/surfaces/Dialog.jsx":"df38640e4056","components/surfaces/Tabs.jsx":"08a92d0fadcc","ui_kits/website/Docs.jsx":"db823ba16e4f","ui_kits/website/Home.jsx":"628650a2f0b6","ui_kits/website/ProjectDetail.jsx":"6206a41036c6"},"inlinedExternals":[],"unexposedExports":[]} */

(() => {

const __ds_ns = (window.OpenLabDesignSystem_6a83ff = window.OpenLabDesignSystem_6a83ff || {});

const __ds_scope = {};

(__ds_ns.__errors = __ds_ns.__errors || []);

// components/feedback/Badge.jsx
try { (() => {
const tones = {
  neutral: {
    background: 'var(--bg-subtle)',
    color: 'var(--text-secondary)'
  },
  accent: {
    background: 'var(--bg-support)',
    color: 'var(--accent)'
  },
  success: {
    background: 'var(--accent)',
    color: '#fff'
  },
  danger: {
    background: 'var(--color-error-bg)',
    color: 'var(--color-error)'
  }
};
function Badge({
  children,
  tone = 'neutral'
}) {
  return /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: 'var(--font-mono)',
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: 0.5,
      padding: '3px 8px',
      borderRadius: 'var(--radius-sm)',
      display: 'inline-block',
      ...tones[tone]
    }
  }, children);
}
Object.assign(__ds_scope, { Badge });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Badge.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Tag.jsx
try { (() => {
function Tag({
  children,
  active = false,
  onClick
}) {
  return /*#__PURE__*/React.createElement("span", {
    onClick: onClick,
    style: {
      fontFamily: 'var(--font-mono)',
      fontSize: 10,
      fontWeight: 600,
      padding: '6px 14px',
      borderRadius: 'var(--radius-pill)',
      background: active ? 'var(--accent)' : 'var(--bg-support)',
      color: active ? '#fff' : 'var(--accent)',
      cursor: onClick ? 'pointer' : 'default',
      display: 'inline-block'
    }
  }, children);
}
Object.assign(__ds_scope, { Tag });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Tag.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Toast.jsx
try { (() => {
const tones = {
  info: {
    background: 'var(--bg-dark)',
    border: 'var(--color-line-dark)',
    accent: 'var(--accent-bright)'
  },
  success: {
    background: 'var(--bg-dark)',
    border: 'var(--color-line-dark)',
    accent: 'var(--accent-bright)'
  },
  error: {
    background: '#fff',
    border: 'var(--color-error-border)',
    accent: 'var(--color-error)'
  }
};
function Toast({
  message,
  tone = 'info',
  onClose
}) {
  const t = tones[tone] || tones.info;
  const dark = tone !== 'error';
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      padding: '12px 14px',
      borderRadius: 'var(--radius-md)',
      background: t.background,
      border: `1px solid ${t.border}`,
      boxShadow: 'var(--shadow-raised)',
      fontFamily: 'var(--font-mono)',
      fontSize: 'var(--fs-body-sm)',
      color: dark ? 'var(--text-on-dark)' : 'var(--color-error)',
      maxWidth: 320
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 6,
      height: 6,
      borderRadius: '50%',
      background: t.accent,
      flexShrink: 0
    }
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      flex: 1
    }
  }, message), onClose && /*#__PURE__*/React.createElement("span", {
    onClick: onClose,
    style: {
      cursor: 'pointer',
      opacity: 0.6
    }
  }, "\xD7"));
}
Object.assign(__ds_scope, { Toast });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Toast.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Tooltip.jsx
try { (() => {
const {
  useState
} = React;
function Tooltip({
  children,
  label,
  side = 'top'
}) {
  const [show, setShow] = useState(false);
  const pos = {
    top: {
      bottom: '120%'
    },
    bottom: {
      top: '120%'
    }
  }[side] || {
    bottom: '120%'
  };
  return /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'relative',
      display: 'inline-block'
    },
    onMouseEnter: () => setShow(true),
    onMouseLeave: () => setShow(false)
  }, children, show && /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'absolute',
      left: '50%',
      transform: 'translateX(-50%)',
      ...pos,
      background: 'var(--bg-dark)',
      color: 'var(--text-on-dark)',
      fontFamily: 'var(--font-mono)',
      fontSize: 10,
      padding: '5px 9px',
      borderRadius: 'var(--radius-sm)',
      whiteSpace: 'nowrap',
      zIndex: 10
    }
  }, label));
}
Object.assign(__ds_scope, { Tooltip });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Tooltip.jsx", error: String((e && e.message) || e) }); }

// components/forms/Button.jsx
try { (() => {
const sizes = {
  sm: {
    padding: '6px 12px',
    fontSize: 'var(--fs-body-sm)'
  },
  md: {
    padding: '9px 18px',
    fontSize: 'var(--fs-body)'
  },
  lg: {
    padding: '12px 24px',
    fontSize: 14
  }
};
const variants = {
  primary: {
    background: 'var(--accent)',
    color: '#fff',
    border: '1px solid var(--accent)'
  },
  secondary: {
    background: 'transparent',
    color: 'var(--accent)',
    border: '1px solid var(--accent)'
  },
  ghost: {
    background: 'transparent',
    color: 'var(--text-primary)',
    border: '1px solid transparent'
  },
  danger: {
    background: 'var(--color-error)',
    color: '#fff',
    border: '1px solid var(--color-error)'
  }
};
function Button({
  children,
  variant = 'primary',
  size = 'md',
  icon,
  disabled = false,
  onClick,
  style
}) {
  const v = variants[variant] || variants.primary;
  const s = sizes[size] || sizes.md;
  return /*#__PURE__*/React.createElement("button", {
    onClick: disabled ? undefined : onClick,
    disabled: disabled,
    style: {
      fontFamily: 'var(--font-mono)',
      fontWeight: 600,
      letterSpacing: 0.2,
      borderRadius: 'var(--radius-md)',
      cursor: disabled ? 'not-allowed' : 'pointer',
      display: 'inline-flex',
      alignItems: 'center',
      gap: 8,
      transition: 'background var(--dur-fast) var(--ease-standard), opacity var(--dur-fast)',
      opacity: disabled ? 0.45 : 1,
      ...v,
      ...s,
      ...style
    }
  }, icon, children);
}
Object.assign(__ds_scope, { Button });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Button.jsx", error: String((e && e.message) || e) }); }

// components/forms/Checkbox.jsx
try { (() => {
function Checkbox({
  label,
  checked,
  onChange,
  disabled = false
}) {
  return /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 8,
      fontFamily: 'var(--font-mono)',
      fontSize: 'var(--fs-body)',
      color: 'var(--text-primary)',
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.5 : 1
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 16,
      height: 16,
      borderRadius: 3,
      border: `1px solid ${checked ? 'var(--accent)' : 'var(--border-light)'}`,
      background: checked ? 'var(--accent)' : 'transparent',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center'
    }
  }, checked && /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#fff',
      fontSize: 11,
      lineHeight: 1
    }
  }, "\u2713")), /*#__PURE__*/React.createElement("input", {
    type: "checkbox",
    checked: checked,
    disabled: disabled,
    onChange: onChange,
    style: {
      display: 'none'
    }
  }), label);
}
Object.assign(__ds_scope, { Checkbox });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Checkbox.jsx", error: String((e && e.message) || e) }); }

// components/forms/IconButton.jsx
try { (() => {
function IconButton({
  icon,
  size = 'md',
  variant = 'ghost',
  disabled = false,
  onClick,
  'aria-label': label
}) {
  const px = size === 'sm' ? 30 : size === 'lg' ? 44 : 36;
  const v = {
    primary: {
      background: 'var(--accent)',
      color: '#fff',
      border: '1px solid var(--accent)'
    },
    secondary: {
      background: 'transparent',
      color: 'var(--accent)',
      border: '1px solid var(--accent)'
    },
    ghost: {
      background: 'transparent',
      color: 'var(--text-primary)',
      border: '1px solid var(--border-light)'
    }
  }[variant];
  return /*#__PURE__*/React.createElement("button", {
    "aria-label": label,
    onClick: disabled ? undefined : onClick,
    disabled: disabled,
    style: {
      width: px,
      height: px,
      borderRadius: 'var(--radius-md)',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.45 : 1,
      transition: 'background var(--dur-fast) var(--ease-standard)',
      ...v
    }
  }, icon);
}
Object.assign(__ds_scope, { IconButton });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/IconButton.jsx", error: String((e && e.message) || e) }); }

// components/forms/Input.jsx
try { (() => {
function Input({
  label,
  placeholder,
  value,
  onChange,
  error,
  disabled = false,
  type = 'text'
}) {
  return /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      fontFamily: 'var(--font-mono)'
    }
  }, label && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 10,
      letterSpacing: 'var(--ls-label)',
      textTransform: 'uppercase',
      color: 'var(--text-secondary)'
    }
  }, label), /*#__PURE__*/React.createElement("input", {
    type: type,
    placeholder: placeholder,
    value: value,
    disabled: disabled,
    onChange: onChange,
    style: {
      fontFamily: 'var(--font-mono)',
      fontSize: 'var(--fs-body)',
      padding: '9px 12px',
      borderRadius: 'var(--radius-sm)',
      border: `1px solid ${error ? 'var(--color-error)' : 'var(--border-light)'}`,
      background: disabled ? 'var(--bg-subtle)' : '#fff',
      color: 'var(--text-primary)',
      outline: 'none'
    },
    onFocus: e => e.target.style.borderColor = 'var(--focus-ring)',
    onBlur: e => e.target.style.borderColor = error ? 'var(--color-error)' : 'var(--border-light)'
  }), error && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 10,
      color: 'var(--color-error)'
    }
  }, error));
}
Object.assign(__ds_scope, { Input });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Input.jsx", error: String((e && e.message) || e) }); }

// components/forms/Radio.jsx
try { (() => {
function Radio({
  label,
  checked,
  onChange,
  disabled = false,
  name
}) {
  return /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 8,
      fontFamily: 'var(--font-mono)',
      fontSize: 'var(--fs-body)',
      color: 'var(--text-primary)',
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.5 : 1
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 16,
      height: 16,
      borderRadius: '50%',
      border: `1px solid ${checked ? 'var(--accent)' : 'var(--border-light)'}`,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center'
    }
  }, checked && /*#__PURE__*/React.createElement("span", {
    style: {
      width: 8,
      height: 8,
      borderRadius: '50%',
      background: 'var(--accent)'
    }
  })), /*#__PURE__*/React.createElement("input", {
    type: "radio",
    name: name,
    checked: checked,
    disabled: disabled,
    onChange: onChange,
    style: {
      display: 'none'
    }
  }), label);
}
Object.assign(__ds_scope, { Radio });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Radio.jsx", error: String((e && e.message) || e) }); }

// components/forms/Select.jsx
try { (() => {
function Select({
  label,
  value,
  onChange,
  options = [],
  disabled = false
}) {
  return /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      fontFamily: 'var(--font-mono)'
    }
  }, label && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 10,
      letterSpacing: 'var(--ls-label)',
      textTransform: 'uppercase',
      color: 'var(--text-secondary)'
    }
  }, label), /*#__PURE__*/React.createElement("select", {
    value: value,
    disabled: disabled,
    onChange: onChange,
    style: {
      fontFamily: 'var(--font-mono)',
      fontSize: 'var(--fs-body)',
      padding: '9px 12px',
      borderRadius: 'var(--radius-sm)',
      border: '1px solid var(--border-light)',
      background: disabled ? 'var(--bg-subtle)' : '#fff',
      color: 'var(--text-primary)'
    }
  }, options.map(o => /*#__PURE__*/React.createElement("option", {
    key: o.value,
    value: o.value
  }, o.label))));
}
Object.assign(__ds_scope, { Select });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Select.jsx", error: String((e && e.message) || e) }); }

// components/forms/Switch.jsx
try { (() => {
function Switch({
  checked,
  onChange,
  disabled = false,
  label
}) {
  return /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 8,
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.5 : 1,
      fontFamily: 'var(--font-mono)',
      fontSize: 'var(--fs-body)',
      color: 'var(--text-primary)'
    }
  }, /*#__PURE__*/React.createElement("span", {
    onClick: disabled ? undefined : onChange,
    style: {
      width: 34,
      height: 20,
      borderRadius: 'var(--radius-pill)',
      background: checked ? 'var(--accent)' : 'var(--border-light)',
      position: 'relative',
      transition: 'background var(--dur-standard) var(--ease-standard)'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'absolute',
      top: 2,
      left: checked ? 16 : 2,
      width: 16,
      height: 16,
      borderRadius: '50%',
      background: '#fff',
      transition: 'left var(--dur-standard) var(--ease-standard)',
      boxShadow: '0 1px 2px rgba(0,0,0,0.25)'
    }
  })), label);
}
Object.assign(__ds_scope, { Switch });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Switch.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/Card.jsx
try { (() => {
function Card({
  children,
  dark = false,
  accent,
  style
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      background: dark ? 'var(--surface-card-dark)' : 'var(--surface-card)',
      borderRadius: 'var(--radius-md)',
      border: dark ? '1px solid var(--border-dark)' : '1px solid var(--border-light)',
      boxShadow: dark ? 'none' : 'var(--shadow-card)',
      padding: 'var(--space-5)',
      position: 'relative',
      paddingLeft: accent ? 'calc(var(--space-5) + 4px)' : 'var(--space-5)',
      color: dark ? 'var(--text-on-dark)' : 'var(--text-primary)',
      fontFamily: 'var(--font-mono)',
      ...style
    }
  }, accent && /*#__PURE__*/React.createElement("span", {
    style: {
      position: 'absolute',
      left: 0,
      top: 8,
      bottom: 8,
      width: 4,
      borderRadius: 2,
      background: accent
    }
  }), children);
}
Object.assign(__ds_scope, { Card });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/Card.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/Dialog.jsx
try { (() => {
function Dialog({
  open,
  title,
  children,
  onClose
}) {
  if (!open) return null;
  return /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'fixed',
      inset: 0,
      background: 'rgba(13,31,26,0.55)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 100
    },
    onClick: onClose
  }, /*#__PURE__*/React.createElement("div", {
    onClick: e => e.stopPropagation(),
    style: {
      background: '#fff',
      borderRadius: 'var(--radius-lg)',
      padding: 'var(--space-6)',
      width: 400,
      boxShadow: 'var(--shadow-raised)',
      fontFamily: 'var(--font-mono)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 'var(--space-4)'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 'var(--fs-h3)',
      fontWeight: 700,
      color: 'var(--text-primary)'
    }
  }, title), /*#__PURE__*/React.createElement("span", {
    onClick: onClose,
    style: {
      cursor: 'pointer',
      color: 'var(--text-tertiary)'
    }
  }, "\xD7")), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 'var(--fs-body)',
      color: 'var(--text-secondary)'
    }
  }, children)));
}
Object.assign(__ds_scope, { Dialog });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/Dialog.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/Tabs.jsx
try { (() => {
const {
  useState
} = React;
function Tabs({
  tabs = [],
  defaultIndex = 0
}) {
  const [i, setI] = useState(defaultIndex);
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 'var(--space-6)',
      borderBottom: '1px solid var(--border-light)'
    }
  }, tabs.map((t, idx) => /*#__PURE__*/React.createElement("div", {
    key: t.label,
    onClick: () => setI(idx),
    style: {
      fontFamily: 'var(--font-mono)',
      fontSize: 'var(--fs-body-sm)',
      fontWeight: 600,
      padding: '10px 2px',
      cursor: 'pointer',
      color: idx === i ? 'var(--accent)' : 'var(--text-tertiary)',
      borderBottom: idx === i ? '2px solid var(--accent)' : '2px solid transparent',
      marginBottom: -1
    }
  }, t.label))), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 'var(--space-4) 0',
      fontFamily: 'var(--font-mono)',
      fontSize: 'var(--fs-body)',
      color: 'var(--text-primary)'
    }
  }, tabs[i] && tabs[i].content));
}
Object.assign(__ds_scope, { Tabs });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/Tabs.jsx", error: String((e && e.message) || e) }); }

// ui_kits/website/Docs.jsx
try { (() => {
function Docs({
  onBack
}) {
  const items = ['Introdução', 'Instalação', 'Configuração', 'Contribuindo', 'FAQ'];
  const [active, setActive] = React.useState(0);
  return /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-mono)',
      display: 'grid',
      gridTemplateColumns: '220px 1fr',
      minHeight: 480
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--bg-support)',
      padding: '28px 20px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    onClick: onBack,
    style: {
      color: 'var(--accent)',
      fontSize: 11,
      cursor: 'pointer',
      marginBottom: 20
    }
  }, "\u2190 voltar"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 10,
      letterSpacing: 2,
      color: 'var(--accent)',
      marginBottom: 12
    }
  }, "DOCUMENTA\xC7\xC3O"), items.map((it, i) => /*#__PURE__*/React.createElement("div", {
    key: it,
    onClick: () => setActive(i),
    style: {
      fontSize: 12,
      padding: '8px 0',
      cursor: 'pointer',
      color: i === active ? 'var(--accent)' : 'var(--text-secondary)',
      fontWeight: i === active ? 700 : 400
    }
  }, it))), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '32px 48px',
      background: '#fff'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 28,
      fontWeight: 700,
      color: 'var(--accent)',
      marginBottom: 16
    }
  }, items[active]), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: 12,
      color: 'var(--text-secondary)',
      lineHeight: 1.8,
      maxWidth: 560,
      marginBottom: 16
    }
  }, "Documenta\xE7\xE3o t\xE9cnica direta e sem rodeios \u2014 cada se\xE7\xE3o assume que quem l\xEA j\xE1 sabe programar, e vai direto ao comando ou decis\xE3o de design relevante."), /*#__PURE__*/React.createElement("div", {
    style: {
      background: '#0D1F1A',
      color: '#A0C4B8',
      borderRadius: 6,
      padding: 16,
      fontSize: 12
    }
  }, "npm install @openlab/labkit")));
}
window.Docs = Docs;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/website/Docs.jsx", error: String((e && e.message) || e) }); }

// ui_kits/website/Home.jsx
try { (() => {
const PROJECTS = [{
  id: 'labkit',
  name: 'labkit',
  desc: 'Toolkit de componentes React para dashboards internos.',
  lang: 'TypeScript',
  stars: 842,
  license: 'MIT',
  tags: ['ui', 'react']
}, {
  id: 'flowctl',
  name: 'flowctl',
  desc: 'CLI para orquestrar pipelines de dados open source.',
  lang: 'Go',
  stars: 1203,
  license: 'Apache-2.0',
  tags: ['cli', 'data']
}, {
  id: 'mesh-auth',
  name: 'mesh-auth',
  desc: 'Camada de autenticação zero-trust para microsserviços.',
  lang: 'Rust',
  stars: 615,
  license: 'MIT',
  tags: ['security', 'infra']
}, {
  id: 'greenqueue',
  name: 'greenqueue',
  desc: 'Fila de mensagens leve com foco em baixa latência.',
  lang: 'Go',
  stars: 398,
  license: 'MIT',
  tags: ['infra', 'queue']
}, {
  id: 'lab-forms',
  name: 'lab-forms',
  desc: 'Validação de formulários declarativa para TypeScript.',
  lang: 'TypeScript',
  stars: 271,
  license: 'MIT',
  tags: ['ui', 'forms']
}, {
  id: 'porthole',
  name: 'porthole',
  desc: 'Observabilidade e tracing distribuído self-hosted.',
  lang: 'Python',
  stars: 954,
  license: 'Apache-2.0',
  tags: ['infra', 'observability']
}];
window.PROJECTS = PROJECTS;
function Home({
  onOpen,
  onDocs
}) {
  const {
    Button,
    Tag,
    Badge,
    Card
  } = window.OpenLabDesignSystem_6a83ff;
  return /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-mono)'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--bg-dark)',
      padding: '64px 48px 56px',
      position: 'relative'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 56
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: "../../assets/logo/lockup-dark.svg",
    style: {
      height: 44
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 24,
      fontSize: 12,
      color: 'var(--text-on-dark-secondary)'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      cursor: 'pointer'
    }
  }, "Projetos"), /*#__PURE__*/React.createElement("span", {
    style: {
      cursor: 'pointer'
    },
    onClick: onDocs
  }, "Docs"), /*#__PURE__*/React.createElement("span", {
    style: {
      cursor: 'pointer'
    }
  }, "Comunidade")), /*#__PURE__*/React.createElement(Button, {
    variant: "secondary",
    size: "sm",
    style: {
      borderColor: 'var(--accent-bright)',
      color: 'var(--accent-bright)'
    }
  }, "GitHub \u2192")), /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 680
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 10,
      letterSpacing: 3,
      color: 'var(--text-on-dark-tertiary)',
      marginBottom: 16
    }
  }, "OPEN SOURCE SOLUTIONS"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 46,
      fontWeight: 200,
      color: 'var(--text-on-dark)',
      letterSpacing: -1,
      lineHeight: 1.1
    }
  }, "Software aberto,"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 46,
      fontWeight: 700,
      color: 'var(--accent-bright)',
      letterSpacing: -1,
      lineHeight: 1.1,
      marginBottom: 20
    }
  }, "constru\xEDdo em p\xFAblico."), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: 13,
      color: 'var(--text-on-dark-secondary)',
      lineHeight: 1.7,
      maxWidth: 520
    }
  }, "A OpenLab \xE9 um laborat\xF3rio de software open source: ferramentas, bibliotecas e servi\xE7os publicados com rigor t\xE9cnico e abertura total de c\xF3digo."), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 12,
      marginTop: 28
    }
  }, /*#__PURE__*/React.createElement(Button, null, "Explorar projetos"), /*#__PURE__*/React.createElement(Button, {
    variant: "ghost",
    style: {
      color: 'var(--text-on-dark)'
    }
  }, "Ler o manual de marca")))), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '48px 48px 64px',
      background: '#fff'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      marginBottom: 24
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 22,
      fontWeight: 600,
      color: 'var(--accent)'
    }
  }, "Projetos"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 8
    }
  }, /*#__PURE__*/React.createElement(Tag, {
    active: true
  }, "Todos"), /*#__PURE__*/React.createElement(Tag, null, "ui"), /*#__PURE__*/React.createElement(Tag, null, "infra"), /*#__PURE__*/React.createElement(Tag, null, "cli"))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(3,1fr)',
      gap: 16
    }
  }, PROJECTS.map(p => /*#__PURE__*/React.createElement("div", {
    key: p.id,
    onClick: () => onOpen(p.id),
    style: {
      cursor: 'pointer'
    }
  }, /*#__PURE__*/React.createElement(Card, {
    style: {
      height: '100%'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-start'
    }
  }, /*#__PURE__*/React.createElement("b", {
    style: {
      fontSize: 14,
      color: 'var(--text-primary)'
    }
  }, p.name), /*#__PURE__*/React.createElement(Badge, {
    tone: "accent"
  }, p.license)), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: 11,
      color: 'var(--text-secondary)',
      lineHeight: 1.6,
      minHeight: 48
    }
  }, p.desc), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      fontSize: 10,
      color: 'var(--text-tertiary)',
      marginTop: 8
    }
  }, /*#__PURE__*/React.createElement("span", null, p.lang), /*#__PURE__*/React.createElement("span", null, "\u2605 ", p.stars))))))));
}
window.Home = Home;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/website/Home.jsx", error: String((e && e.message) || e) }); }

// ui_kits/website/ProjectDetail.jsx
try { (() => {
function ProjectDetail({
  id,
  onBack
}) {
  const {
    Badge,
    Tag,
    Button,
    IconButton
  } = window.OpenLabDesignSystem_6a83ff;
  const p = window.PROJECTS.find(x => x.id === id) || window.PROJECTS[0];
  return /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'var(--font-mono)',
      background: '#fff'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      background: 'var(--bg-dark)',
      padding: '32px 48px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    onClick: onBack,
    style: {
      color: 'var(--text-on-dark-tertiary)',
      fontSize: 11,
      cursor: 'pointer',
      marginBottom: 20
    }
  }, "\u2190 voltar"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-end'
    }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 32,
      fontWeight: 700,
      color: 'var(--text-on-dark)'
    }
  }, p.name), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: 12,
      color: 'var(--text-on-dark-secondary)',
      maxWidth: 480
    }
  }, p.desc), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 8,
      marginTop: 12
    }
  }, p.tags.map(t => /*#__PURE__*/React.createElement(Tag, {
    key: t
  }, t)))), /*#__PURE__*/React.createElement(Button, null, "\u2B50 Star ", p.stars))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr 240px',
      gap: 32,
      padding: '32px 48px'
    }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 14,
      fontWeight: 600,
      color: 'var(--text-primary)',
      marginBottom: 10
    }
  }, "# README.md"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: 12,
      color: 'var(--text-secondary)',
      lineHeight: 1.8,
      marginBottom: 16
    }
  }, p.name, " \xE9 distribu\xEDdo sob licen\xE7a ", p.license, ". Escrito em ", p.lang, ", com testes de integra\xE7\xE3o e CI aberto \u2014 todo commit e discuss\xE3o de design fica p\xFAblico no reposit\xF3rio."), /*#__PURE__*/React.createElement("div", {
    style: {
      background: '#0D1F1A',
      color: '#A0C4B8',
      borderRadius: 6,
      padding: 16,
      fontSize: 12,
      lineHeight: 1.7
    }
  }, "$ git clone https://github.com/openlab-software/", p.name, /*#__PURE__*/React.createElement("br", null), "$ cd ", p.name, " && make install")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 10,
      letterSpacing: 2,
      color: 'var(--text-tertiary)',
      marginBottom: 8
    }
  }, "SOBRE"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
      fontSize: 11,
      color: 'var(--text-secondary)'
    }
  }, /*#__PURE__*/React.createElement("div", null, "Linguagem: ", /*#__PURE__*/React.createElement("b", {
    style: {
      color: 'var(--text-primary)'
    }
  }, p.lang)), /*#__PURE__*/React.createElement("div", null, "Licen\xE7a: ", /*#__PURE__*/React.createElement("b", {
    style: {
      color: 'var(--text-primary)'
    }
  }, p.license)), /*#__PURE__*/React.createElement("div", null, "Stars: ", /*#__PURE__*/React.createElement("b", {
    style: {
      color: 'var(--text-primary)'
    }
  }, p.stars))), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 20
    }
  }, /*#__PURE__*/React.createElement(Badge, {
    tone: "success"
  }, "Manuten\xE7\xE3o ativa")))));
}
window.ProjectDetail = ProjectDetail;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/website/ProjectDetail.jsx", error: String((e && e.message) || e) }); }

__ds_ns.Badge = __ds_scope.Badge;

__ds_ns.Tag = __ds_scope.Tag;

__ds_ns.Toast = __ds_scope.Toast;

__ds_ns.Tooltip = __ds_scope.Tooltip;

__ds_ns.Button = __ds_scope.Button;

__ds_ns.Checkbox = __ds_scope.Checkbox;

__ds_ns.IconButton = __ds_scope.IconButton;

__ds_ns.Input = __ds_scope.Input;

__ds_ns.Radio = __ds_scope.Radio;

__ds_ns.Select = __ds_scope.Select;

__ds_ns.Switch = __ds_scope.Switch;

__ds_ns.Card = __ds_scope.Card;

__ds_ns.Dialog = __ds_scope.Dialog;

__ds_ns.Tabs = __ds_scope.Tabs;

})();
