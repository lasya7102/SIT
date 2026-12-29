import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';

// Placeholder for modules scheduled in later phases. Shows no fake data.
export default function ComingSoon({ icon, title, phase, description }) {
  return (
    <Card>
      <EmptyState icon={icon} title={`${title} is coming in ${phase}`} description={description} />
    </Card>
  );
}
