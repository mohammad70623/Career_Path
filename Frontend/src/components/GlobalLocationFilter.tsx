import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Globe,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X
} from 'lucide-react';

import { useCareer } from '../context/CareerContext';
import {
  ALL_CITIES_OPTION,
  ALL_REGIONS_OPTION,
  ALL_STATES_OPTION,
  EMPLOYMENT_TYPES,
  EXPERIENCE_LEVELS,
  GLOBAL_REGIONS,
  GLOBAL_REMOTE_COUNTRY,
  GLOBAL_REMOTE_REGION,
  INDUSTRIES,
  JOB_TYPES,
  POPULAR_DESTINATIONS,
  SALARY_RANGES,
  WORK_AUTHORIZATIONS,
  getCitiesForState,
  getCountryMeta,
  getCountryObjectsForRegion,
  getStatesForCountry
} from '../data/globalLocations';

interface ComboboxOption {
  value: string;
  label: string;
  sublabel?: string;
  prefix?: string;
  isWildcard?: boolean;
}

interface SearchableComboboxProps {
  label: string;
  icon: React.ReactNode;
  value: string;
  options: ComboboxOption[];
  placeholder: string;
  searchPlaceholder: string;
  disabled?: boolean;
  onSelect: (value: string) => void;
  onClear?: () => void;
  clearable?: boolean;
}

const SearchableCombobox: React.FC<SearchableComboboxProps> = ({
  label,
  icon,
  value,
  options,
  placeholder,
  searchPlaceholder,
  disabled = false,
  onSelect,
  onClear,
  clearable = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel || '').toLowerCase().includes(q)
    );
  }, [options, query]);

  const closeDropdown = () => {
    setIsOpen(false);
    setQuery('');
    setHighlightedIdx(0);
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setQuery('');
        setHighlightedIdx(0);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!isOpen && (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === ' ')) {
      e.preventDefault();
      setIsOpen(true);
      return;
    }
    if (!isOpen) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      closeDropdown();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        filteredOptions.length > 0 ? Math.min(prev + 1, filteredOptions.length - 1) : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && filteredOptions[highlightedIdx]) {
      e.preventDefault();
      onSelect(filteredOptions[highlightedIdx].value);
      closeDropdown();
    }
  };

  return (
    <div ref={containerRef} className="relative space-y-1" onKeyDown={handleKeyDown}>
      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-base-content/70 uppercase tracking-wider">
        {icon}
        <span>{label}</span>
      </label>

      <div className="relative flex items-center">
        <button
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-all ${
            disabled
              ? 'bg-base-200/70 border-base-300/70 text-base-content/45 cursor-not-allowed'
              : isOpen
              ? 'bg-base-100 border-primary ring-2 ring-primary/15 text-primary'
              : 'bg-base-100 border-base-300 text-primary hover:border-base-content/35'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0 truncate">
            {selectedOption?.prefix && (
              <span className="text-sm leading-none shrink-0">{selectedOption.prefix}</span>
            )}
            <span className="truncate">{selectedOption?.label || value || placeholder}</span>
          </span>

          <span className="flex items-center gap-1 shrink-0">
            {clearable && onClear && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label={`Clear ${label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onClear();
                  closeDropdown();
                }}
                className="p-0.5 rounded hover:bg-base-200 text-base-content/45 hover:text-primary"
              >
                <X className="w-3 h-3" />
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-base-content/50 transition-transform ${
                isOpen ? 'rotate-180' : ''
              }`}
            />
          </span>
        </button>
      </div>

      {isOpen && (
        <div
          role="listbox"
          className="absolute z-40 left-0 right-0 mt-1.5 bg-base-100 border border-base-300 rounded-xl shadow-xl overflow-hidden"
        >
          <div className="p-2 border-b border-base-200 bg-base-200/40">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-base-content/45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightedIdx(0);
                }}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-base-100 border border-base-300 rounded-lg text-primary placeholder:text-base-content/40 focus:outline-none focus:border-primary"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setHighlightedIdx(0);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-base-content/45 hover:text-primary"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-base-content/50">
                No matching options for &ldquo;{query}&rdquo;
              </div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIdx;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => {
                      onSelect(opt.value);
                      closeDropdown();
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-primary/8 text-primary font-semibold'
                        : isHighlighted
                        ? 'bg-base-200/80 text-primary'
                        : 'text-base-content hover:bg-base-200/60'
                    } ${opt.isWildcard ? 'border-b border-base-200/80 font-semibold' : ''}`}
                  >
                    <span className="flex items-center gap-2 min-w-0 truncate">
                      {opt.prefix && (
                        <span className="text-sm leading-none shrink-0">{opt.prefix}</span>
                      )}
                      <span className="truncate">{opt.label}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {opt.sublabel && (
                        <span className="text-[10px] font-mono text-base-content/45">
                          {opt.sublabel}
                        </span>
                      )}
                      {isSelected && <Check className="w-3.5 h-3.5 text-accent" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface GlobalLocationFilterProps {
  className?: string;
  liveResultCount?: number | null;
  liveResultLabel?: string;
  onApplyFilters?: () => void;
  showApplyButton?: boolean;
}

export const GlobalLocationFilter: React.FC<GlobalLocationFilterProps> = ({
  className = '',
  liveResultCount = null,
  liveResultLabel = 'matches',
  onApplyFilters,
  showApplyButton = false
}) => {
  const { jobFilters, updateFilter, applyLocationPreset, resetFilters } = useCareer();
  const [isCriteriaExpanded, setIsCriteriaExpanded] = useState(true);

  const isRemoteGlobal = jobFilters.region === GLOBAL_REMOTE_REGION;
  const activeCountryMeta = useMemo(
    () => getCountryMeta(jobFilters.country),
    [jobFilters.country]
  );

  const countryOptions: ComboboxOption[] = useMemo(() => {
    return getCountryObjectsForRegion(jobFilters.region).map((entry) => ({
      value: entry.name,
      label: entry.name,
      isWildcard: entry.name === GLOBAL_REMOTE_COUNTRY
    }));
  }, [jobFilters.region]);

  const stateOptions: ComboboxOption[] = useMemo(() => {
    return getStatesForCountry(jobFilters.region, jobFilters.country).map((s) => ({
      value: s,
      label: s,
      isWildcard: s === ALL_STATES_OPTION
    }));
  }, [jobFilters.region, jobFilters.country]);

  const cityOptions: ComboboxOption[] = useMemo(() => {
    return getCitiesForState(jobFilters.region, jobFilters.country, jobFilters.state).map((ct) => ({
      value: ct,
      label: ct,
      isWildcard: ct === ALL_CITIES_OPTION
    }));
  }, [jobFilters.region, jobFilters.country, jobFilters.state]);

  const activeCriteriaCount = [
    jobFilters.jobType !== 'All',
    jobFilters.employment !== 'All',
    jobFilters.experience !== 'All',
    jobFilters.industry !== 'All',
    jobFilters.salary !== 'Any Salary',
    jobFilters.workAuth !== 'Any'
  ].filter(Boolean).length;

  const locationSummary = useMemo(() => {
    if (isRemoteGlobal) {
      return `${GLOBAL_REMOTE_COUNTRY} (${GLOBAL_REMOTE_REGION})`;
    }
    const parts = [
      jobFilters.city && jobFilters.city !== ALL_CITIES_OPTION ? jobFilters.city : null,
      jobFilters.state && jobFilters.state !== ALL_STATES_OPTION ? jobFilters.state : null,
      jobFilters.country || null
    ].filter(Boolean);
    const regionLabel =
      jobFilters.region && jobFilters.region !== ALL_REGIONS_OPTION
        ? ` (${jobFilters.region})`
        : activeCountryMeta?.region
        ? ` (${activeCountryMeta.region})`
        : '';
    return `${parts.join(', ') || 'Global'}${regionLabel}`;
  }, [isRemoteGlobal, jobFilters, activeCountryMeta]);

  const activeFilterPills = useMemo(() => {
    const pills: { key: string; label: string; onDismiss: () => void }[] = [];
    if (!isRemoteGlobal && jobFilters.city && jobFilters.city !== ALL_CITIES_OPTION) {
      pills.push({
        key: 'city',
        label: `City: ${jobFilters.city}`,
        onDismiss: () => updateFilter('city', ALL_CITIES_OPTION)
      });
    }
    if (!isRemoteGlobal && jobFilters.state && jobFilters.state !== ALL_STATES_OPTION) {
      pills.push({
        key: 'state',
        label: `State: ${jobFilters.state}`,
        onDismiss: () => updateFilter('state', ALL_STATES_OPTION)
      });
    }
    if (jobFilters.industry && jobFilters.industry !== 'All') {
      pills.push({
        key: 'industry',
        label: jobFilters.industry,
        onDismiss: () => updateFilter('industry', 'All')
      });
    }
    if (jobFilters.jobType && jobFilters.jobType !== 'All') {
      pills.push({
        key: 'jobType',
        label: jobFilters.jobType,
        onDismiss: () => updateFilter('jobType', 'All')
      });
    }
    if (jobFilters.employment && jobFilters.employment !== 'All') {
      pills.push({
        key: 'employment',
        label: jobFilters.employment,
        onDismiss: () => updateFilter('employment', 'All')
      });
    }
    if (jobFilters.experience && jobFilters.experience !== 'All') {
      pills.push({
        key: 'experience',
        label: `${jobFilters.experience} Level`,
        onDismiss: () => updateFilter('experience', 'All')
      });
    }
    if (jobFilters.salary && jobFilters.salary !== 'Any Salary') {
      pills.push({
        key: 'salary',
        label: jobFilters.salary,
        onDismiss: () => updateFilter('salary', 'Any Salary')
      });
    }
    if (jobFilters.workAuth && jobFilters.workAuth !== 'Any') {
      pills.push({
        key: 'workAuth',
        label: jobFilters.workAuth,
        onDismiss: () => updateFilter('workAuth', 'Any')
      });
    }
    return pills;
  }, [isRemoteGlobal, jobFilters, updateFilter]);

  return (
    <div
      className={`bg-base-100 border border-base-300 rounded-2xl p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-4 ${className}`}
    >
      {/* ROW 1: 7 Global Regions + All Regions + Global Remote Pills */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-base-300/80">
        <div className="flex items-center gap-2 shrink-0">
          <Globe className="w-4 h-4 text-primary" />
          <span className="text-xs font-bold uppercase tracking-wider text-primary">
            Global Region
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {GLOBAL_REGIONS.map((region) => {
            const isActive = jobFilters.region === region;
            return (
              <button
                key={region}
                type="button"
                onClick={() => updateFilter('region', region)}
                className={`px-3 py-1.5 rounded-full text-xs transition-all duration-150 ${
                  isActive
                    ? 'bg-primary text-primary-content font-semibold shadow-xs'
                    : 'bg-base-200/80 text-base-content/75 hover:bg-base-300 hover:text-base-content font-medium'
                }`}
              >
                {region}
              </button>
            );
          })}
        </div>
      </div>

      {/* ROW 2: Searchable Cascading Geo Comboboxes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <SearchableCombobox
          label="Country"
          icon={<MapPin className="w-3 h-3 text-accent" />}
          value={jobFilters.country}
          options={countryOptions}
          placeholder="Select country..."
          searchPlaceholder="Search country..."
          disabled={isRemoteGlobal}
          onSelect={(val) => updateFilter('country', val)}
        />

        <SearchableCombobox
          label="State / Province / Division"
          icon={<Building2 className="w-3 h-3 text-secondary" />}
          value={jobFilters.state || ALL_STATES_OPTION}
          options={stateOptions}
          placeholder={ALL_STATES_OPTION}
          searchPlaceholder="Search state or division..."
          disabled={isRemoteGlobal}
          clearable={Boolean(jobFilters.state && jobFilters.state !== ALL_STATES_OPTION)}
          onClear={() => updateFilter('state', ALL_STATES_OPTION)}
          onSelect={(val) => updateFilter('state', val)}
        />

        <SearchableCombobox
          label="Metropolitan City / Hub"
          icon={<Compass className="w-3 h-3 text-primary" />}
          value={jobFilters.city || ALL_CITIES_OPTION}
          options={cityOptions}
          placeholder={ALL_CITIES_OPTION}
          searchPlaceholder="Search city or tech hub..."
          disabled={isRemoteGlobal}
          clearable={Boolean(jobFilters.city && jobFilters.city !== ALL_CITIES_OPTION)}
          onClear={() => updateFilter('city', ALL_CITIES_OPTION)}
          onSelect={(val) => updateFilter('city', val)}
        />
      </div>

      {/* ROW 2.5: Quick Popular Destinations Bar */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-base-content/55 mr-1">
          <Sparkles className="w-3 h-3 text-accent" />
          Popular:
        </span>
        {POPULAR_DESTINATIONS.map((dest) => {
          const isActive =
            jobFilters.country === dest.country &&
            (dest.city === ALL_CITIES_OPTION || jobFilters.city === dest.city);
          return (
            <button
              key={dest.label}
              type="button"
              onClick={() => applyLocationPreset(dest)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all ${
                isActive
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold'
                  : 'bg-base-200/50 border-base-300/80 text-base-content/75 hover:bg-base-200 hover:text-primary'
              }`}
            >
              <span>{dest.label}</span>
            </button>
          );
        })}
      </div>

      {/* ROW 3: Collapsible 6-Parameter Job Criteria Grid */}
      <div className="pt-2 border-t border-base-300/60">
        <div className="flex items-center justify-between pb-2.5">
          <button
            type="button"
            onClick={() => setIsCriteriaExpanded(!isCriteriaExpanded)}
            className="flex items-center gap-2 text-xs font-bold text-primary uppercase tracking-wider hover:opacity-80 transition-opacity"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-accent" />
            <span>Job Parameters &amp; Employment Filters</span>
            <span className="badge badge-xs bg-base-200 text-base-content/70 border border-base-300 font-mono px-1.5">
              6 Filters
            </span>
            {isCriteriaExpanded ? (
              <ChevronUp className="w-3.5 h-3.5 text-base-content/50" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-base-content/50" />
            )}
          </button>

          {activeCriteriaCount > 0 && (
            <span className="text-[11px] font-semibold text-accent bg-accent/10 px-2 py-0.5 rounded-md">
              {activeCriteriaCount} Custom {activeCriteriaCount === 1 ? 'Filter' : 'Filters'} Active
            </span>
          )}
        </div>

        {isCriteriaExpanded && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
            {/* 1. Work Mode */}
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-base-content/60 uppercase tracking-wider">
                Work Mode
              </label>
              <select
                value={jobFilters.jobType}
                onChange={(e) => updateFilter('jobType', e.target.value)}
                className="select select-xs w-full bg-base-100 border border-base-300 rounded-lg text-xs font-medium text-primary focus:border-primary focus:outline-hidden"
              >
                {JOB_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Employment */}
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-base-content/60 uppercase tracking-wider">
                Employment
              </label>
              <select
                value={jobFilters.employment}
                onChange={(e) => updateFilter('employment', e.target.value)}
                className="select select-xs w-full bg-base-100 border border-base-300 rounded-lg text-xs font-medium text-primary focus:border-primary focus:outline-hidden"
              >
                {EMPLOYMENT_TYPES.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. Seniority */}
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-base-content/60 uppercase tracking-wider">
                Seniority
              </label>
              <select
                value={jobFilters.experience}
                onChange={(e) => updateFilter('experience', e.target.value)}
                className="select select-xs w-full bg-base-100 border border-base-300 rounded-lg text-xs font-medium text-primary focus:border-primary focus:outline-hidden"
              >
                {EXPERIENCE_LEVELS.map((exp) => (
                  <option key={exp} value={exp}>
                    {exp}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Industry */}
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-base-content/60 uppercase tracking-wider">
                Industry
              </label>
              <select
                value={jobFilters.industry}
                onChange={(e) => updateFilter('industry', e.target.value)}
                className="select select-xs w-full bg-base-100 border border-base-300 rounded-lg text-xs font-medium text-primary focus:border-primary focus:outline-hidden"
              >
                {INDUSTRIES.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind}
                  </option>
                ))}
              </select>
            </div>

            {/* 5. Salary */}
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-base-content/60 uppercase tracking-wider">
                Target Salary
              </label>
              <select
                value={jobFilters.salary}
                onChange={(e) => updateFilter('salary', e.target.value)}
                className="select select-xs w-full bg-base-100 border border-base-300 rounded-lg text-xs font-medium text-primary focus:border-primary focus:outline-hidden"
              >
                {SALARY_RANGES.map((sal) => (
                  <option key={sal} value={sal}>
                    {sal}
                  </option>
                ))}
              </select>
            </div>

            {/* 6. Work Authorization */}
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-base-content/60 uppercase tracking-wider truncate">
                Visa / Work Permit
              </label>
              <select
                value={jobFilters.workAuth}
                onChange={(e) => updateFilter('workAuth', e.target.value)}
                className="select select-xs w-full bg-base-100 border border-base-300 rounded-lg text-xs font-medium text-primary focus:border-primary focus:outline-hidden"
              >
                {WORK_AUTHORIZATIONS.map((wa) => (
                  <option key={wa} value={wa}>
                    {wa}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM SUMMARY BAR: Synchronized Target, Dismissible Pills, Live Count & Reset */}
      <div className="pt-3 border-t border-base-300/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5 text-base-content/75">
          <span className="font-semibold text-primary">Target:</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-base-content bg-base-200/90 px-2.5 py-0.5 rounded-md border border-base-300/60">
            <span>{locationSummary}</span>
          </span>

          {activeFilterPills.map((pill) => (
            <span
              key={pill.key}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-base-200 border border-base-300 text-[11px] font-medium text-base-content/80"
            >
              <span>{pill.label}</span>
              <button
                type="button"
                onClick={pill.onDismiss}
                aria-label={`Remove ${pill.label} filter`}
                className="text-base-content/45 hover:text-primary"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}

          {liveResultCount !== null && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent/10 text-accent font-semibold text-[11px]">
              {liveResultCount} {liveResultLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
          {showApplyButton && onApplyFilters && (
            <button
              type="button"
              onClick={onApplyFilters}
              className="btn btn-xs btn-primary rounded-lg font-semibold px-3"
            >
              Apply Filters
            </button>
          )}
          <button
            type="button"
            onClick={resetFilters}
            className="btn btn-ghost btn-xs text-base-content/60 hover:text-base-content hover:bg-base-200 gap-1.5 font-medium rounded-lg"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Filters</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default GlobalLocationFilter;
