import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import Card from '../components/ui/Card';
import ResumeCard from '../components/resume/ResumeCard';
import SkillsPanel from '../components/resume/SkillsPanel';
import EducationList from '../components/resume/EducationList';
import ResumeHistory from '../components/resume/ResumeHistory';
import FormField from '../components/ui/FormField';
import Button from '../components/ui/Button';
import { profileApi, authApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const WORK_MODES = [
  { value: '', label: 'No preference' },
  { value: 'REMOTE', label: 'Remote' },
  { value: 'HYBRID', label: 'Hybrid' },
  { value: 'ONSITE', label: 'On-site' },
];

// "a, b, c"  <->  ['a', 'b', 'c']
const listToText = (list) => (list || []).join(', ');
const textToList = (text) => text.split(',').map((s) => s.trim()).filter(Boolean);

function toForm(user) {
  return {
    name: user.name || '',
    phone: user.phone || '',
    college: user.college || '',
    degree: user.degree || '',
    branch: user.branch || '',
    graduationYear: user.graduationYear ?? '',
    cgpa: user.cgpa ?? '',
    targetRoles: listToText(user.targetRoles),
    preferredLocations: listToText(user.preferredLocations),
    workMode: user.workMode || '',
    minStipend: user.minStipend ?? 0,
  };
}

export default function Profile() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState(() => toForm(user));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [pwSaving, setPwSaving] = useState(false);

  // Keep the form in sync if the user object is replaced (e.g. after login in another tab).
  useEffect(() => setForm(toForm(user)), [user]);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const validateProfile = () => {
    const next = {};
    if (!form.name.trim()) next.name = 'Name is required';
    if (form.phone && !/^[0-9+\-\s()]{7,20}$/.test(form.phone)) next.phone = 'Phone number looks invalid';
    if (form.graduationYear !== '' && (form.graduationYear < 2000 || form.graduationYear > 2100)) next.graduationYear = 'Enter a year between 2000 and 2100';
    if (form.cgpa !== '' && (form.cgpa < 0 || form.cgpa > 10)) next.cgpa = 'CGPA must be between 0 and 10';
    if (form.minStipend === '' || form.minStipend < 0) next.minStipend = 'Enter 0 or more';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    if (!validateProfile()) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        college: form.college.trim(),
        degree: form.degree.trim(),
        branch: form.branch.trim(),
        targetRoles: textToList(form.targetRoles),
        preferredLocations: textToList(form.preferredLocations),
        workMode: form.workMode,
        minStipend: Number(form.minStipend),
        // null clears the field on the server instead of sending an invalid empty string
        graduationYear: form.graduationYear === '' ? null : Number(form.graduationYear),
        cgpa: form.cgpa === '' ? null : Number(form.cgpa),
      };
      const data = await profileApi.update(payload);
      setUser(data.user);
      toast.success('Profile saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    const next = {};
    if (!pw.currentPassword) next.currentPassword = 'Enter your current password';
    if (pw.newPassword.length < 8) next.newPassword = 'Use at least 8 characters';
    else if (!/[A-Za-z]/.test(pw.newPassword) || !/\d/.test(pw.newPassword)) next.newPassword = 'Include at least one letter and one number';
    if (pw.confirm !== pw.newPassword) next.confirm = 'Passwords do not match';
    setPwErrors(next);
    if (Object.keys(next).length) return;

    setPwSaving(true);
    try {
      await authApi.changePassword({ currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Password changed');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPwSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="space-y-6">
      <form onSubmit={saveProfile} className="space-y-6" noValidate>
        <Card title="Personal information" subtitle="Used to personalise your experience">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full name" name="name" value={form.name} onChange={onChange} error={errors.name} />
            <FormField label="Email" name="email" value={user.email} disabled hint="Your email is your login and cannot be changed" />
            <FormField label="Phone" name="phone" value={form.phone} onChange={onChange} error={errors.phone} placeholder="+91 98765 43210" />
            <FormField label="College" name="college" value={form.college} onChange={onChange} />
            <FormField label="Degree" name="degree" value={form.degree} onChange={onChange} placeholder="B.Tech" />
            <FormField label="Branch" name="branch" value={form.branch} onChange={onChange} placeholder="Computer Science" />
            <FormField label="Graduation year" name="graduationYear" type="number" value={form.graduationYear} onChange={onChange} error={errors.graduationYear} placeholder="2027" />
            <FormField label="CGPA" name="cgpa" type="number" step="0.01" value={form.cgpa} onChange={onChange} error={errors.cgpa} placeholder="8.5" />
          </div>
        </Card>

        <Card title="Career preferences" subtitle="These will guide recommendations in later phases">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Target roles" name="targetRoles" value={form.targetRoles} onChange={onChange} hint="Separate with commas, e.g. Backend Developer, Full Stack Developer" />
            <FormField label="Preferred locations" name="preferredLocations" value={form.preferredLocations} onChange={onChange} hint="Separate with commas, e.g. Hyderabad, Bengaluru" />
            <FormField label="Work mode" name="workMode" as="select" value={form.workMode} onChange={onChange}>
              {WORK_MODES.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </FormField>
            <FormField label="Minimum stipend (₹ / month)" name="minStipend" type="number" min="0" value={form.minStipend} onChange={onChange} error={errors.minStipend} />
          </div>
          <div className="mt-6 flex justify-end">
            <Button type="submit" loading={saving}>Save changes</Button>
          </div>
        </Card>
      </form>

      <Card title="Resume" subtitle="Your active resume">
        <ResumeCard />
      </Card>

      <Card title="Extracted skills" subtitle="Edit them if the parser missed or added something">
        <SkillsPanel />
      </Card>

      <Card title="Education" subtitle="Found in your resume">
        <EducationList />
      </Card>

      <Card title="Previous resumes" subtitle="Kept so you can switch back or download them">
        <ResumeHistory />
      </Card>

      <Card title="Account settings">
        <form onSubmit={changePassword} className="grid gap-4 sm:grid-cols-3" noValidate>
          <FormField label="Current password" name="currentPassword" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))} error={pwErrors.currentPassword} />
          <FormField label="New password" name="newPassword" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))} error={pwErrors.newPassword} />
          <FormField label="Confirm new password" name="confirm" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} error={pwErrors.confirm} />
          <div className="flex items-center justify-between sm:col-span-3">
            <Button type="button" variant="ghost" onClick={handleLogout}><LogOut className="h-4 w-4" /> Log out</Button>
            <Button type="submit" variant="secondary" loading={pwSaving}>Change password</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
