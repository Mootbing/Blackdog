"use client";
import * as React from "react";
import { cn } from "../utils";

export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> {
  onSearch?: (value: string) => void;
  onChange?: (value: string) => void;
  debounceMs?: number;
  label?: string;
}

const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (
    {
      className,
      onSearch,
      onChange,
      debounceMs = 300,
      label,
      value: controlledValue,
      defaultValue = "",
      placeholder = "Search...",
      id,
      ...props
    },
    ref,
  ) => {
    const inputId = id || React.useId();
    const [internalValue, setInternalValue] = React.useState(
      String(defaultValue),
    );
    const debounceRef = React.useRef<ReturnType<typeof setTimeout>>(undefined);

    const isControlled = controlledValue !== undefined;
    const currentValue = isControlled ? String(controlledValue) : internalValue;

    const handleChange = React.useCallback(
      (e: React.ChangeEvent<HTMLInputElement>) => {
        const newValue = e.target.value;
        if (!isControlled) {
          setInternalValue(newValue);
        }
        onChange?.(newValue);

        if (onSearch) {
          clearTimeout(debounceRef.current);
          debounceRef.current = setTimeout(() => {
            onSearch(newValue);
          }, debounceMs);
        }
      },
      [isControlled, onChange, onSearch, debounceMs],
    );

    const handleClear = React.useCallback(() => {
      if (!isControlled) {
        setInternalValue("");
      }
      onChange?.("");
      onSearch?.("");
      clearTimeout(debounceRef.current);
    }, [isControlled, onChange, onSearch]);

    React.useEffect(() => {
      return () => clearTimeout(debounceRef.current);
    }, []);

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            {label}
          </label>
        )}
        <div className="relative">
          {/* Magnifying glass icon */}
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z"
              clipRule="evenodd"
            />
          </svg>

          <input
            ref={ref}
            id={inputId}
            type="search"
            value={currentValue}
            onChange={handleChange}
            placeholder={placeholder}
            className={cn(
              "h-10 w-full rounded-md border border-border bg-white dark:bg-gray-800 pl-9 pr-9 text-sm text-gray-900 dark:text-gray-100 transition-colors placeholder:text-gray-400",
              "focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20",
              "disabled:cursor-not-allowed disabled:opacity-50",
              // Hide native search clear button
              "[&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden",
              className,
            )}
            {...props}
          />

          {/* Clear button */}
          {currentValue && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500"
              aria-label="Clear search"
            >
              <svg
                className="h-4 w-4"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
              </svg>
            </button>
          )}
        </div>
      </div>
    );
  },
);

SearchInput.displayName = "SearchInput";

export { SearchInput };
