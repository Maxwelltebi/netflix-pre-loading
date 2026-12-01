import { StorageIcon } from './Icons';

export function OriginCard({ videos, sending }: { videos: number; sending: number }) {
  return (
    <div className="origin">
      <div className="origin__icon">
        <StorageIcon size={22} />
      </div>
      <div className="origin__text">
        <span className="origin__name">Main storage</span>
        <span className="origin__sub">Far away · holds all {videos} videos</span>
      </div>
      <div className="origin__count">
        <span className="origin__num">{sending}</span>
        <span className="origin__sub">sending now</span>
      </div>
    </div>
  );
}
