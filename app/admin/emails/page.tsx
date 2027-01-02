import { SectionHeading, BodyText } from '@/app/components/atoms/text'
import RunDripEmailsButton from '@/app/components/organisms/admin/RunDripEmailsButton'

/**
 * Admin emails page: manual triggers for the backend's email jobs.
 * Currently just the daily drip-release pass (the same run the GitHub
 * Actions schedule performs twice daily). Future email jobs add their
 * trigger here.
 */
export default function AdminEmailsPage() {
  return (
    <>
      <SectionHeading>Emails</SectionHeading>
      <BodyText>
        Run email jobs on demand. The daily drip job emails every subscriber
        about videos released since the last run.
      </BodyText>

      <div className="mb-4">
        <RunDripEmailsButton />
      </div>
    </>
  )
}