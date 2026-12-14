import { useEffect, useState } from 'react';
import { permissionChecks, rpc, type Member } from '../lib/access';
import { resolvePrivateFile } from '../lib/privateFiles';
import type { AbsenceJustification, EmployeeProfile, TimeEntry } from '../types';
import { EmployeeDetailPage } from './EmployeeDetailPage';

type Activity = { entries: TimeEntry[]; absences: AbsenceJustification[] };
type Props = {
  member: Member;
  employee: EmployeeProfile;
  sites: { id: string; name: string }[];
  onBack: () => void;
  onEdit?: () => void;
  showNotice: (message: string) => void;
};

const emptyActivity: Activity = { entries: [], absences: [] };

export function DelegatedEmployeeDetail({ member, employee, sites, onBack, onEdit, showNotice }: Props) {
  const { hasPermission, hasAllPermissions } = permissionChecks(member);
  const [activity, setActivity] = useState(emptyActivity);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await rpc<Activity>('delegated_employee_activity', { p_id: employee.id });
        const absences = await Promise.all(result.absences.map(async absence => ({
          ...absence,
          photos: (await Promise.allSettled((absence.photos ?? []).map(resolvePrivateFile)))
            .flatMap(file => file.status === 'fulfilled' ? [file.value] : []),
        })));
        if (active) setActivity({ entries: result.entries, absences });
      } catch (error) {
        if (active) showNotice(error instanceof Error ? error.message : 'Não foi possível carregar a assiduidade.');
      }
    }
    void load();
    return () => { active = false; };
  }, [employee.id, revision, showNotice]);

  async function decide(id: string, action: 'approve' | 'reject') {
    await rpc('module_write', { p_module: 'absences', p_action: action, p_id: id, p_data: {} });
    setRevision(value => value + 1);
  }

  return <EmployeeDetailPage employee={employee} sites={sites} entries={activity.entries}
    onBack={onBack} onEdit={onEdit} showNotice={showNotice} delegated={{
      showSalary: hasPermission('employees.view_salary'),
      showEntries: hasPermission('time_entries.read'),
      showAbsences: hasPermission('absences.read'),
      absences: activity.absences,
      registerEntry: hasAllPermissions(['time_entries.read', 'time_entries.create']) ? async entry => {
        const { employee_id, site_id, entry_type, work_date, recorded_at, notes } = entry;
        await rpc('module_write', { p_module: 'time_entries', p_action: 'create', p_id: null,
          p_data: { employee_id, site_id, entry_type, work_date, recorded_at, notes } });
        setRevision(value => value + 1);
      } : undefined,
      approveAbsence: hasAllPermissions(['absences.read', 'absences.approve']) ? id => decide(id, 'approve') : undefined,
      rejectAbsence: hasAllPermissions(['absences.read', 'absences.reject']) ? id => decide(id, 'reject') : undefined,
    }} />;
}
