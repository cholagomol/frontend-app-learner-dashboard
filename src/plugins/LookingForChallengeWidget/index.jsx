import React, { useState, useEffect, useMemo } from 'react';

import { getAuthenticatedHttpClient } from '@edx/frontend-platform/auth';
import { getConfig } from '@edx/frontend-platform';
import { useIntl } from '@edx/frontend-platform/i18n';
import { Card, Hyperlink, Icon } from '@openedx/paragon';
import {
  ArrowForward, ExpandMore, ExpandLess, Event, Person, Search,
} from '@openedx/paragon/icons';

import { useInitializeLearnerHome } from 'data/hooks';
import moreCoursesSVG from 'assets/more-courses-sidewidget.svg';
import { baseAppUrl } from 'data/services/lms/urls';

import { findCoursesWidgetClicked } from './track';
import messages from './messages';
import './index.scss';

export const arrowIcon = (<Icon className="mx-1" src={ArrowForward} />);

// How many courses the panel lists
const MAX_RECOMMENDATIONS = 5;

// The panel's own words. The MFE translation files have no entries for them, so they are picked by
// the page language here: Thai, otherwise English run through window.kkuTr (the KKU texts in the other
// languages of the language menu, loaded by the kku_theme Tutor plugin; English when it is missing).
const TEXTS = {
  th: {
    title: 'คอร์สแนะนำสำหรับคุณ',
    related: 'จากหมวดที่คุณเรียน: {cats}',
    plusLatest: ' และคอร์สใหม่ล่าสุด',
    latest: 'คอร์สใหม่ล่าสุดที่เปิดให้เรียน',
    selfPaced: 'เรียนตามอัธยาศัย',
    instructorLed: 'เรียนตามกำหนดการ',
    starts: 'เริ่ม',
    noDescription: 'ดูรายละเอียดคอร์สและหัวข้อที่จะได้เรียน',
    learnMore: 'ดูรายละเอียด',
    explore: 'ค้นหาคอร์สทั้งหมด',
    loading: 'กำลังโหลดคอร์สแนะนำ...',
  },
  en: {
    title: 'Recommendations for you',
    related: 'Based on what you study: {cats}',
    plusLatest: ', and the newest courses',
    latest: 'The newest courses open for enrollment',
    selfPaced: 'Self-paced',
    instructorLed: 'Instructor-led',
    starts: 'Starts',
    noDescription: 'See what the course covers and how it runs.',
    learnMore: 'Learn more',
    explore: 'Explore courses',
    loading: 'Loading recommended courses...',
  },
};

const courseIdOf = (course) => course.id || course.course_id;

// Course categories: the Studio taxonomy "หมวดรายวิชา", served by the LMS (kku_theme) as
// { tags: { courseId: [category] }, en: { category: English name } }. The letters of the course
// number were used before, but every KKU number starts with "KA", so every course looked related.
const fetchCategories = async () => {
  try {
    const response = await fetch(`${getConfig().LMS_BASE_URL}/kku/course-categories.json`);
    return response.ok ? await response.json() : { tags: {}, en: {} };
  } catch (err) {
    return { tags: {}, en: {} };
  }
};

export const LookingForChallengeWidget = () => {
  const { formatMessage, locale } = useIntl();
  const { data: learnerData } = useInitializeLearnerHome();
  const [recommendations, setRecommendations] = useState([]);
  const [reason, setReason] = useState('');
  const [openId, setOpenId] = useState(null);
  const [loading, setLoading] = useState(true);

  const isThai = String(locale || '').toLowerCase().startsWith('th');
  const kkuTr = (x) => ((typeof window !== 'undefined' && window.kkuTr) ? window.kkuTr(x, locale) : x);
  // One object per language, so the effect below (which depends on it) does not run on every render
  const text = useMemo(() => (isThai ? TEXTS.th : kkuTr(TEXTS.en)), [isThai, locale]); // eslint-disable-line react-hooks/exhaustive-deps
  const courseSearchUrl = learnerData?.platformSettings?.courseSearchUrl || '';
  const hyperlinkDestination = baseAppUrl(courseSearchUrl) || '';

  useEffect(() => {
    const fetchCourses = async () => {
      try {
        const client = getAuthenticatedHttpClient();
        const [response, categories] = await Promise.all([
          client.get(`${getConfig().LMS_BASE_URL}/api/courses/v1/courses/?page_size=100`),
          fetchCategories(),
        ]);
        const allCourses = response?.data?.results || [];
        const tagsByLowerId = {};
        Object.entries(categories.tags || {}).forEach(([id, tags]) => { tagsByLowerId[id.toLowerCase()] = tags; });
        const categoriesOf = (id) => tagsByLowerId[String(id || '').toLowerCase()] || [];
        const nameOf = (cat) => (isThai ? cat : kkuTr((categories.en || {})[cat] || cat));

        // Courses the learner is not enrolled in
        const enrolledCourses = learnerData?.courses || [];
        const enrolledIds = new Set();
        enrolledCourses.forEach(c => {
          const enrolledId = c?.courseRun?.courseId || c?.id || c?.course_id || c?.course?.id;
          if (enrolledId) { enrolledIds.add(enrolledId); }
        });
        const nonEnrolled = allCourses.filter(
          course => !enrolledIds.has(course.id) && !enrolledIds.has(course.course_id),
        );

        // First the courses sharing the most categories with the learner's own courses, then the newest
        const enrolledCategories = new Set();
        enrolledIds.forEach(id => categoriesOf(id).forEach(cat => enrolledCategories.add(cat)));
        const shared = (course) => categoriesOf(courseIdOf(course)).filter(cat => enrolledCategories.has(cat));
        const byNewest = (a, b) => (b.start ? new Date(b.start).getTime() : 0)
          - (a.start ? new Date(a.start).getTime() : 0);
        const related = nonEnrolled.filter(c => shared(c).length)
          .sort((a, b) => shared(b).length - shared(a).length || byNewest(a, b));
        const relatedIds = new Set(related.map(courseIdOf));
        const others = nonEnrolled.filter(c => !relatedIds.has(courseIdOf(c))).sort(byNewest);
        const list = [...related, ...others].slice(0, MAX_RECOMMENDATIONS);

        // Why these courses: the categories they share with the learner's, in the page language
        const shownCategories = [];
        list.forEach(c => shared(c).forEach(cat => {
          if (!shownCategories.includes(cat)) { shownCategories.push(cat); }
        }));
        const relatedShown = list.filter(c => shared(c).length).length;
        setReason(shownCategories.length
          ? text.related.replace('{cats}', shownCategories.slice(0, 3).map(nameOf).join(' · '))
            + (relatedShown < list.length ? text.plusLatest : '')
          : text.latest);

        setRecommendations(list);
        setOpenId(list.length ? courseIdOf(list[0]) : null);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error('Failed to fetch recommended courses:', err);
      } finally {
        setLoading(false);
      }
    };

    if (learnerData) {
      fetchCourses();
    }
  }, [learnerData, text]);

  if (loading) {
    return (
      <div id="recommended-courses-widget" className="kku-reco kku-reco-loading">
        <div className="spinner-border spinner-border-sm text-primary mr-2" role="status" />
        <span className="text-muted small">{text.loading}</span>
      </div>
    );
  }

  // Nothing to recommend: the original "Looking for a new challenge?" card
  if (!recommendations.length) {
    return (
      <Card orientation="horizontal" id="looking-for-challenge-widget">
        <Card.ImageCap
          src={moreCoursesSVG}
          srcAlt="course side widget"
        />
        <Card.Body className="m-auto pr-2">
          <h4>
            {formatMessage(messages.lookingForChallengePrompt)}
          </h4>
          <h5>
            <Hyperlink
              variant="brand"
              destination={hyperlinkDestination}
              onClick={findCoursesWidgetClicked(hyperlinkDestination)}
              className="d-flex align-items-center"
            >
              {formatMessage(messages.findCoursesButton, { arrow: arrowIcon })}
            </Hyperlink>
          </h5>
        </Card.Body>
      </Card>
    );
  }

  const renderItem = (course) => {
    const courseId = courseIdOf(course);
    const isOpen = openId === courseId;
    const detailsUrl = baseAppUrl(`/courses/${courseId}/about`);
    const imgUrl = course.media?.course_image?.uri ? baseAppUrl(course.media.course_image.uri) : moreCoursesSVG;
    const panelId = `kku-reco-${courseId.replace(/[^a-zA-Z0-9]/g, '-')}`;
    return (
      <li key={courseId} className={`kku-reco-item${isOpen ? ' is-open' : ''}`}>
        <button
          type="button"
          className="kku-reco-head"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => setOpenId(isOpen ? null : courseId)}
        >
          <span className="kku-reco-thumb"><img src={imgUrl} alt="" /></span>
          <span className="kku-reco-name">{course.name}</span>
          <Icon className="kku-reco-chevron" src={isOpen ? ExpandLess : ExpandMore} />
        </button>
        {isOpen && (
          <div className="kku-reco-body" id={panelId}>
            <p className="kku-reco-desc">{course.short_description || text.noDescription}</p>
            <div className="kku-reco-foot">
              <div className="kku-reco-meta">
                {course.start_display && (
                  <span><Icon src={Event} />{text.starts} {course.start_display}</span>
                )}
                <span><Icon src={Person} />{course.pacing === 'self' ? text.selfPaced : text.instructorLed}</span>
              </div>
              <a className="btn btn-primary kku-reco-cta" href={detailsUrl}>{text.learnMore}</a>
            </div>
          </div>
        )}
      </li>
    );
  };

  return (
    <section id="recommended-courses-widget" className="kku-reco" aria-labelledby="kku-reco-title">
      <h3 id="kku-reco-title" className="kku-reco-title">{text.title}</h3>
      <p className="kku-reco-reason">{reason}</p>
      <ul className="kku-reco-list">
        {recommendations.map(renderItem)}
      </ul>
      <a
        className="kku-reco-explore"
        href={hyperlinkDestination}
        onClick={findCoursesWidgetClicked(hyperlinkDestination)}
      >
        <Icon src={Search} />{text.explore}
      </a>
    </section>
  );
};

LookingForChallengeWidget.propTypes = {};

export default LookingForChallengeWidget;
