"use client";
import * as React from "react";
import { cn } from "../utils";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "onChange"> {
  options: SelectOption[];
  value?: string;
  onChange?: (value: string) => void;
  defaultValue?: string;
  placeholder?: string;
  label?: string;
  error?: string;
  disabled?: boolean;
}

const Select = React.forwardRef<HTMLDivElement, SelectProps>(
  (
    {
      className,
      options,
      value: controlledValue,
      onChange,
      defaultValue = "",
      placeholder = "Select...",
      label,
      error,
      disabled = false,
      id,
      ...props
    },
    ref,
  ) => {
    const selectId = id || React.useId();
    const [internalValue, setInternalValue] = React.useState(defaultValue);
    const [isOpen, setIsOpen] = React.useState(false);
    const [highlightIndex, setHighlightIndex] = React.useState(-1);
    const containerRef = React.useRef<HTMLDivElement>(null);
    const listRef = React.useRef<HTMLUListElement>(null);

    const isControlled = controlledValue !== undefined;
    const currentValue = isControlled ? controlledValue : internalValue;

    const selectedOption = options.find((o) => o.value === currentValue);
    const enabledOptions = options.filter((o) => !o.disabled);

    const selectOption = React.useCallback(
      (optionValue: string) => {
        if (!isControlled) {
          setInternalValue(optionValue);
        }
        onChange?.(optionValue);
        setIsOpen(false);
      },
      [isControlled, onChange],
    );

    // Close on outside click
    React.useEffect(() => {
      if (!isOpen) return;

      const handleClick = (e: MouseEvent) => {
        if (
          containerRef.current &&
          !containerRef.current.contains(e.target as Node)
        ) {
          setIsOpen(false);
        }
      };
      document.addEventListener("mousedown", handleClick);
      return () => document.removeEventListener("mousedown", handleClick);
    }, [isOpen]);

    // Scroll highlighted option into view
    React.useEffect(() => {
      if (!isOpen || highlightIndex < 0 || !listRef.current) return;
      const items = listRef.current.querySelectorAll("[data-option]");
      items[highlightIndex]?.scrollIntoView({ block: "nearest" });
    }, [highlightIndex, isOpen]);

    const handleKeyDown = React.useCallback(
      (e: React.KeyboardEvent) => {
        if (disabled) return;

        switch (e.key) {
          case "Enter":
          case " ": {
            e.preventDefault();
            if (isOpen && highlightIndex >= 0) {
              const opt = enabledOptions[highlightIndex];
              if (opt) selectOption(opt.value);
            } else {
              setIsOpen(true);
              setHighlightIndex(
                enabledOptions.findIndex((o) => o.value === currentValue),
              );
            }
            break;
          }
          case "ArrowDown": {
            e.preventDefault();
            if (!isOpen) {
              setIsOpen(true);
              setHighlightIndex(
                enabledOptions.findIndex((o) => o.value === currentValue),
              );
            } else {
              setHighlightIndex((i) =>
                i < enabledOptions.length - 1 ? i + 1 : 0,
              );
            }
            break;
          }
          case "ArrowUp": {
            e.preventDefault();
            if (isOpen) {
              setHighlightIndex((i) =>
                i > 0 ? i - 1 : enabledOptions.length - 1,
              );
            }
            break;
          }
          case "Escape": {
            e.preventDefault();
            setIsOpen(false);
            break;
          }
          case "Home": {
            if (isOpen) {
              e.preventDefault();
              setHighlightIndex(0);
            }
            break;
          }
          case "End": {
            if (isOpen) {
              e.preventDefault();
              setHighlightIndex(enabledOptions.length - 1);
            }
            break;
          }
        }
      },
      [disabled, isOpen, highlightIndex, enabledOptions, currentValue, selectOption],
    );

    const listboxId = `${selectId}-listbox`;

    return (
      <div className={cn("flex flex-col gap-1.5", className)} {...props}>
        {label && (
          <label
            htmlFor={selectId}
            className="text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            {label}
          </label>
        )}
        <div ref={containerRef} className="relative">
          <button
            ref={ref as React.Ref<HTMLButtonElement>}
            id={selectId}
            type="button"
            role="combobox"
            aria-expanded={isOpen}
            aria-haspopup="listbox"
            aria-controls={listboxId}
            aria-invalid={error ? true : undefined}
            disabled={disabled}
            className={cn(
              "flex h-10 w-full items-center justify-between rounded-md border border-border bg-white dark:bg-gray-800 px-3 text-sm transition-colors dark:text-gray-100",
              "focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20",
              "disabled:cursor-not-allowed disabled:opacity-50",
              error && "border-destructive focus:border-destructive focus:ring-destructive/20",
            )}
            onClick={() => {
              if (!disabled) {
                setIsOpen((prev) => !prev);
                if (!isOpen) {
                  setHighlightIndex(
                    enabledOptions.findIndex((o) => o.value === currentValue),
                  );
                }
              }
            }}
            onKeyDown={handleKeyDown}
          >
            <span className={cn(!selectedOption && "text-gray-400")}>
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            <svg
              className={cn(
                "h-4 w-4 shrink-0 text-gray-400 transition-transform",
                isOpen && "rotate-180",
              )}
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                clipRule="evenodd"
              />
            </svg>
          </button>

          {isOpen && (
            <ul
              ref={listRef}
              id={listboxId}
              role="listbox"
              className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border border-border bg-white dark:bg-gray-800 py-1 shadow-lg animate-fade-in"
            >
              {options.map((option, idx) => {
                const enabledIdx = enabledOptions.indexOf(option);
                const isHighlighted = enabledIdx === highlightIndex;
                const isSelected = option.value === currentValue;

                return (
                  <li
                    key={option.value}
                    role="option"
                    data-option
                    aria-selected={isSelected}
                    aria-disabled={option.disabled}
                    className={cn(
                      "flex cursor-pointer items-center px-3 py-2 text-sm",
                      isHighlighted && "bg-primary-50 text-primary-700",
                      isSelected && !isHighlighted && "bg-gray-50 dark:bg-gray-700",
                      option.disabled && "cursor-not-allowed opacity-50",
                      !option.disabled && !isHighlighted && "hover:bg-gray-50 dark:hover:bg-gray-700",
                    )}
                    onClick={() => {
                      if (!option.disabled) {
                        selectOption(option.value);
                      }
                    }}
                    onMouseEnter={() => {
                      if (!option.disabled) {
                        setHighlightIndex(enabledIdx);
                      }
                    }}
                  >
                    <span className="flex-1">{option.label}</span>
                    {isSelected && (
                      <svg
                        className="h-4 w-4 text-primary-600"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                      >
                        <path
                          fillRule="evenodd"
                          d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
                          clipRule="evenodd"
                        />
                      </svg>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {error && (
          <p className="text-xs text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);

Select.displayName = "Select";

export { Select };
