import { Link } from 'react-router';
import { timeAgo } from '../format.js';
import { useFetch } from '../useFetch.js';
import { TOPICS } from '../topics.js';

// The three newest stories, for the home pages.
export default function LatestNews() {
  const { data } = useFetch('/news');
  const stories = data?.filter((item) => item.text).slice(0, 3);
  if (!stories?.length) return null;

  return (
    <section className="latest-news">
      <h2>School news</h2>
      <div>
        {stories.map((story) => {
          const { Icon } = TOPICS[story.topic];
          return (
            <Link key={story.id} to="/news" className={`story ${story.topic}`}>
              <Icon size={26} aria-hidden />
              <strong>{story.title}</strong>
              <small>{story.class_name ?? 'Whole school'}, {timeAgo(story.created_at)}</small>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
