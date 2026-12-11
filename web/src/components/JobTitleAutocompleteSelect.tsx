import React, { useId, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import './jobTitleAutocomplete.css';

interface JobTitleSelectProps {
  inputId?: string;
  value: string;
  onChange: (jobTitle: string) => void;
  existingJobs?: string[];
  placeholder?: string;
}

const DEFAULT_JOBS = [
  'Mestre de Obra',
  'Encarregado Geral',
  'Pedreiro',
  'Servente de Obra',
  'Carpinteiro de Cofragem',
  'Ferreiro Armador',
  'Eletricista de Obras',
  'Canalizador',
  'Pintor',
  'Azulejista',
  'Estucador',
  'Técnico de Obra',
  'Técnico de Instalações',
  'Operador de Máquinas',
  'Soldador',
  'Serralheiro Civil',
  'Engenheiro de Obra',
  'Arquiteto',
  'Técnico de Segurança no Trabalho',
];

export const JobTitleAutocompleteSelect: React.FC<JobTitleSelectProps> = ({
  inputId,
  value,
  onChange,
  existingJobs = [],
  placeholder = 'Digite o cargo (ex: Pedreiro, Eletricista...)',
}) => {
  const { t } = useLanguage();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [customJobsList, setCustomJobsList] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('castello_custom_job_titles') ?? '[]');
      return Array.isArray(saved) ? saved.filter((job): job is string => typeof job === 'string') : [];
    } catch {
      return [];
    }
  });

  const query = value.trim();
  const options = new Map<string, string>();
  for (const job of [...DEFAULT_JOBS, ...existingJobs, ...customJobsList]) {
    const title = job.trim();
    if (title) options.set(title.toLowerCase(), title);
  }
  const matches = [...options].filter(([key]) => key.includes(query.toLowerCase()));
  const canAdd = Boolean(query) && !options.has(query.toLowerCase());
  const showResults = isOpen && (matches.length > 0 || canAdd);

  function choose(job: string) {
    onChange(job);
    inputRef.current?.focus({ preventScroll: true });
    setIsOpen(false);
  }

  function addJob() {
    const next = [query, ...customJobsList];
    setCustomJobsList(next);
    try {
      localStorage.setItem('castello_custom_job_titles', JSON.stringify(next));
    } catch {
      // The title can still be saved with the employee if browser storage is unavailable.
    }
    choose(query);
  }

  return (
    <div className="job-title-autocomplete" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
    }} onKeyDown={event => {
      if (event.key === 'Escape' && showResults) {
        event.preventDefault();
        event.stopPropagation();
        inputRef.current?.focus({ preventScroll: true });
        setIsOpen(false);
      }
    }}>
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        placeholder={placeholder}
        autoComplete="off"
        aria-controls={showResults ? listId : undefined}
        value={value}
        onFocus={() => setIsOpen(true)}
        onClick={() => setIsOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
        }}
      />

      {showResults && (
        <div className="job-title-options" id={listId} role="group" aria-label={t('Sugestões de cargo')}>
          {matches.map(([key, job]) => <button key={key} type="button" onClick={() => choose(job)}>{job}</button>)}
          {canAdd && <button className="job-title-add" type="button" onClick={addJob}>
            <Plus size={15} aria-hidden="true" />{t('Adicionar cargo')}
          </button>}
        </div>
      )}
    </div>
  );
};

