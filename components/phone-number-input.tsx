"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Delete, Search } from "lucide-react";
import "flag-icons/css/flag-icons.min.css";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/min";

interface PhoneNumberInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  variant?: "default" | "dialer";
  compact?: boolean;
  showKeypad?: boolean;
  keypadMode?: "number" | "tone";
  onDialpadTone?: (tone: string) => void;
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

const countries = getCountries()
  .map((country) => ({
    code: country,
    name: countryNames.of(country) ?? country,
    callingCode: getCountryCallingCode(country),
  }))
  .sort((first, second) => first.name.localeCompare(second.name));

export default function PhoneNumberInput({
  id,
  label,
  value,
  onChange,
  required = false,
  disabled = false,
  variant = "default",
  compact = false,
  showKeypad = false,
  keypadMode = "number",
  onDialpadTone,
}: PhoneNumberInputProps) {
  const [country, setCountry] = useState<CountryCode>("PK");
  const [nationalNumber, setNationalNumber] = useState("");
  const [countryOpen, setCountryOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");
  const [countryOpensUp, setCountryOpensUp] = useState(false);
  const [lastEmittedValue, setLastEmittedValue] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const parsedValue = value ? parsePhoneNumberFromString(value) : undefined;
  const isLocallyEdited = lastEmittedValue === value;
  const activeCountry =
    !isLocallyEdited && parsedValue?.country ? parsedValue.country : country;
  const displayedNumber = isLocallyEdited
    ? nationalNumber
    : parsedValue?.nationalNumber ?? value;
  const filteredCountries = countries.filter((item) =>
    `${item.name} ${item.code} +${item.callingCode}`
      .toLowerCase()
      .includes(countrySearch.trim().toLowerCase()),
  );

  useEffect(() => {
    if (!countryOpen) return;
    searchRef.current?.focus();
    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !pickerRef.current?.contains(event.target)
      ) {
        setCountryOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setCountryOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [countryOpen]);

  function emitValue(nextValue: string) {
    if (nextValue === value) return;
    setLastEmittedValue(nextValue);
    onChange(nextValue);
  }

  function handleCountryChange(value: string) {
    const nextCountry = countries.find((item) => item.code === value)?.code;
    if (!nextCountry) return;

    setCountry(nextCountry);
    setCountryOpen(false);
    setCountrySearch("");
    const currentNumber = displayedNumber;
    const parsed = currentNumber
      ? parsePhoneNumberFromString(currentNumber, nextCountry)
      : null;
    if (parsed) {
      emitValue(parsed.number);
    } else if (currentNumber) {
      const digits = currentNumber.replace(/\D/g, "").replace(/^0/, "");
      emitValue(`+${getCountryCallingCode(nextCountry)}${digits}`);
    } else {
      emitValue("");
    }
  }

  function handleNumberChange(input: string) {
    setCountry(activeCountry);
    setNationalNumber(input);
    if (!input.trim()) {
      emitValue("");
      return;
    }

    if (input.trim().startsWith("+")) {
      const parsed = parsePhoneNumberFromString(input);
      if (parsed?.country) {
        setCountry(parsed.country);
        setNationalNumber(parsed.nationalNumber);
      }
      emitValue(parsed?.number ?? input.trim());
      return;
    }

    const parsed = parsePhoneNumberFromString(input, activeCountry);
    if (parsed) {
      emitValue(parsed.number);
      return;
    }

    const digits = input.replace(/\D/g, "").replace(/^0/, "");
    emitValue(`+${getCountryCallingCode(activeCountry)}${digits}`);
  }

  const selectedCountry = countries.find(
    (item) => item.code === activeCountry,
  );
  const isDialer = variant === "dialer";
  const isCompact = compact && !isDialer;

  function handleKeypadPress(key: string) {
    if (keypadMode === "tone") {
      onDialpadTone?.(key);
    } else if (/^\d$/.test(key)) {
      handleNumberChange(`${displayedNumber}${key}`);
    }
  }

  function handleBackspace() {
    if (keypadMode !== "number") return;
    handleNumberChange(displayedNumber.slice(0, -1));
  }

  return (
    <div>
      <label
        className={`${
          isDialer
            ? "sr-only"
            : isCompact
              ? "block text-[13px] font-medium text-text"
              : "block text-[13px] font-medium text-text"
        }`}
        htmlFor={id}
      >
        {label}
      </label>
      <div
        className={`grid min-w-0 ${
          isDialer
            ? "grid-cols-[76px_minmax(0,1fr)] gap-2"
            : isCompact
              ? "mt-1.5 grid-cols-[minmax(76px,0.9fr)_minmax(0,3fr)] gap-2"
              : "mt-1.5 grid-cols-[minmax(105px,0.9fr)_minmax(0,3fr)] gap-2"
        }`}
      >
        <div className="relative min-w-0" ref={pickerRef}>
          <button
            aria-expanded={countryOpen}
            aria-haspopup="listbox"
            aria-label={`${label} country: ${selectedCountry?.name ?? activeCountry}`}
            className={`flex w-full min-w-0 items-center justify-center border text-left font-medium outline-none transition focus-visible:ring-2 disabled:cursor-not-allowed ${
              isDialer
                ? "h-11 gap-1.5 rounded-[10px] border-border-input bg-surface px-[14px] font-sans text-[14px] font-medium text-text hover:bg-surface-soft focus-visible:border-brand-700 focus-visible:ring-brand-700/15 disabled:bg-surface-soft"
                : isCompact
                  ? "h-11 gap-2 rounded-[10px] border-border-input bg-surface px-[14px] font-sans text-[14px] font-medium text-ink hover:bg-surface-soft focus:border-brand-700 focus-visible:ring-brand-700/15 disabled:bg-surface-soft"
                  : "h-11 gap-2 rounded-[10px] border-border-input bg-surface px-[14px] font-sans text-[14px] font-medium text-ink hover:bg-surface-soft focus:border-brand-700 focus-visible:ring-brand-700/15 disabled:bg-surface-soft"
            }`}
            disabled={disabled || keypadMode === "tone"}
            onClick={() => {
              if (!countryOpen && pickerRef.current) {
                const bounds = pickerRef.current.getBoundingClientRect();
                const roomBelow = window.innerHeight - bounds.bottom;
                setCountryOpensUp(roomBelow < 320 && bounds.top > roomBelow);
              }
              setCountryOpen((open) => !open);
              setCountrySearch("");
            }}
            type="button"
          >
            {selectedCountry && (
              <span
                aria-hidden="true"
                className={`fi fi-${selectedCountry.code.toLowerCase()} shrink-0 rounded-[2px] ${isDialer ? "text-sm" : "text-base"}`}
              />
            )}
            <span className={`min-w-0 ${isDialer ? "truncate text-xs" : "flex-1 truncate"}`}>
              {isDialer
                ? `+${selectedCountry?.callingCode}`
                : selectedCountry?.name}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`h-4 w-4 shrink-0 text-muted transition-transform ${countryOpen ? "rotate-180" : ""}`}
            />
          </button>
          {countryOpen && (
            <div
              className={`absolute left-0 z-[60] w-[min(304px,calc(100vw-2rem))] rounded-[12px] border border-border bg-surface p-2 shadow-[0_18px_40px_-18px_rgba(5,54,33,.20)] ${countryOpensUp ? "bottom-full mb-2" : "top-full mt-2"}`}
            >
              <div className="flex h-11 items-center gap-2 rounded-[10px] border border-border-input px-[14px] focus-within:border-brand-700 focus-within:ring-2 focus-within:ring-brand-700/15">
                <Search
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-muted"
                />
                <input
                  aria-label="Search country or calling code"
                  autoComplete="off"
                  className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted"
                  onChange={(event) => setCountrySearch(event.target.value)}
                  placeholder="Search country or code"
                  ref={searchRef}
                  type="search"
                  value={countrySearch}
                />
              </div>
              <div
                aria-label="Countries"
                className="mt-2 max-h-60 overflow-y-auto overscroll-contain"
                role="listbox"
              >
                {filteredCountries.map((item) => (
                  <button
                    aria-selected={item.code === activeCountry}
                    className="flex h-10 w-full items-center gap-2 rounded-[10px] px-[14px] text-left font-sans text-[14px] text-ink hover:bg-surface-soft focus-visible:bg-surface-soft focus-visible:outline-none"
                    key={item.code}
                    onClick={() => handleCountryChange(item.code)}
                    role="option"
                    type="button"
                  >
                    <span
                      aria-hidden="true"
                      className={`fi fi-${item.code.toLowerCase()} shrink-0 rounded-[2px] text-base`}
                    />
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {item.name}
                    </span>
                    <span className="shrink-0 text-xs text-muted">
                      +{item.callingCode}
                    </span>
                    {item.code === activeCountry && (
                      <Check
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-text"
                      />
                    )}
                  </button>
                ))}
                {filteredCountries.length === 0 && (
                  <p className="px-3 py-5 text-center text-[13px] text-muted">
                    No countries found.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
        <div
          className={`flex min-w-0 items-center border px-3 outline-none focus-within:ring-2 ${
            isDialer
              ? "h-11 rounded-[10px] border-border-input bg-surface focus-within:border-brand-700 focus-within:ring-brand-700/15"
              : isCompact
                ? "h-11 rounded-[10px] border-border-input bg-surface focus-within:border-brand-700 focus-within:ring-brand-700/15 has-[:disabled]:bg-surface-soft"
                : "h-11 rounded-[10px] border-border-input bg-surface focus-within:border-brand-700 focus-within:ring-brand-700/15 has-[:disabled]:bg-surface-soft"
          }`}
        >
          <input
            aria-label={`${label} number`}
            autoComplete="tel"
            className={`h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted disabled:cursor-not-allowed ${
              isDialer
                ? "text-[14px] font-medium tracking-wide text-text"
                : isCompact
                  ? "text-[14px] text-ink"
                  : "text-[14px] text-ink"
            }`}
            disabled={disabled}
            id={id}
            inputMode="tel"
            onChange={(event) => handleNumberChange(event.target.value)}
            placeholder={isDialer ? "Enter number..." : "Phone number"}
            readOnly={keypadMode === "tone"}
            required={required}
            type="tel"
            value={displayedNumber}
          />
          {isDialer && displayedNumber && keypadMode === "number" && (
            <button
              aria-label="Delete last digit"
              className="ml-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-muted transition hover:bg-brand-100 hover:text-brand-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/30"
              disabled={disabled}
              onClick={handleBackspace}
              type="button"
            >
              <Delete aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
      {showKeypad && (
        <div
          aria-label="Dial pad"
          className={`mt-2.5 grid grid-cols-3 ${isDialer ? "gap-2" : "gap-1.5"}`}
          role="group"
        >
          {[
            ["1", ""],
            ["2", "ABC"],
            ["3", "DEF"],
            ["4", "GHI"],
            ["5", "JKL"],
            ["6", "MNO"],
            ["7", "PQRS"],
            ["8", "TUV"],
            ["9", "WXYZ"],
            ["*", ""],
            ["0", "+"],
            ["#", ""],
          ].map(([key, letters]) => (
            <button
              aria-label={letters ? `${key}, ${letters}` : key}
              className={`flex flex-col items-center justify-center border border-border bg-surface-soft text-text transition hover:border-brand-700/30 hover:bg-brand-100 hover:text-brand-900 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 ${isDialer ? "h-10 rounded-[10px]" : "h-10 rounded-[10px]"}`}
              disabled={
                disabled ||
                (keypadMode === "number" && !/^\d$/.test(key))
              }
              key={key}
              onClick={() => handleKeypadPress(key)}
              type="button"
            >
              <span className="font-sans text-[14px] font-medium leading-5">{key}</span>
              {letters && (
                <span className="text-[11px] font-medium leading-3 tracking-[0.14em] text-muted">
                  {letters}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
