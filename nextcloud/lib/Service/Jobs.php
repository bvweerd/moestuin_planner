<?php

declare(strict_types=1);

namespace OCA\Moestuin\Service;

use OCA\Moestuin\AppInfo\Application;
use OCP\Config\IUserConfig;
use OCP\Files\IRootFolder;
use OCP\IDateTimeZone;
use OCP\IURLGenerator;
use OCP\IUser;
use OCP\L10N\IFactory;
use OCP\Mail\IMailer;
use Psr\Log\LoggerInterface;

/**
 * The choices per garden, kept as a setting of the user, and the week list by mail.
 * The planner works out the jobs in the browser and leaves the list here: [[day since 1970, title], …].
 */
class Jobs {
	private const KEY = 'garden-', WEEK = 7, LATE = 21, MAX = 500;

	public function __construct(
		private IUserConfig $config,
		private IRootFolder $root,
		private IMailer $mailer,
		private IFactory $languages,
		private IURLGenerator $urls,
		private IDateTimeZone $zones,
		private LoggerInterface $log,
	) {
	}

	/** Can this user see the file (their own or a shared one)? */
	public function has(string $uid, int $file): bool {
		return $this->root->getUserFolder($uid)->getFirstNodeById($file) !== null;
	}

	public function read(string $uid, int $file): array {
		return $this->clean($this->config->getValueArray($uid, Application::APP_ID, self::KEY . $file, [], true));
	}

	public function write(string $uid, int $file, array $change): array {
		$set = $this->clean($change + $this->read($uid, $file));
		if ($set['mail'] < 0) {
			$set['items'] = []; // no mail: then the list has no business here
		}
		$this->config->setValueArray($uid, Application::APP_ID, self::KEY . $file, $set, true);
		return $set;
	}

	/** Only the known fields, in the right form. */
	public function clean(array $set): array {
		$items = [];
		foreach (is_array($set['items'] ?? null) ? array_slice($set['items'], 0, self::MAX) : [] as $item) {
			if (is_array($item) && is_int($item[0] ?? null) && is_string($item[1] ?? null)) {
				$items[] = [$item[0], $this->line($item[1])];
			}
		}
		$day = is_numeric($set['mail'] ?? null) ? (int)$set['mail'] : -1;
		return [
			'calendar' => is_string($set['calendar'] ?? null) ? mb_substr($set['calendar'], 0, 200) : '',
			'task' => (bool)($set['task'] ?? true),
			'event' => (bool)($set['event'] ?? false),
			'remind' => in_array((int)(is_numeric($set['remind'] ?? null) ? $set['remind'] : 0), [8, -5], true) ? (int)$set['remind'] : 0, // hours from the start of the day; 0: no reminder
			'mail' => $day >= 0 && $day <= 6 ? $day : -1, // 0 is Sunday
			'name' => is_string($set['name'] ?? null) ? $this->line($set['name']) : '',
			'lang' => in_array($set['lang'] ?? null, ['nl', 'sv'], true) ? $set['lang'] : 'en',
			'items' => $items,
			'last' => is_string($set['last'] ?? null) ? substr($set['last'], 0, 10) : '',
		];
	}

	private function line(string $text): string {
		return mb_substr(trim((string)preg_replace('/[\p{C}\s]+/u', ' ', $text)), 0, 200);
	}

	/** Send what is due today. Called every hour; a mail goes out on the chosen day, from six o'clock on the clock of the user. */
	public function due(IUser $user): void {
		$uid = $user->getUID();
		foreach ($this->config->getKeys($uid, Application::APP_ID) as $key) {
			if (preg_match('/^' . self::KEY . '(\d+)$/', $key, $m) !== 1) {
				continue;
			}
			$file = (int)$m[1];
			$set = $this->read($uid, $file);
			$now = $this->now($uid);
			if ($set['mail'] !== (int)$now->format('w') || (int)$now->format('G') < 6 || $set['last'] === $now->format('Y-m-d')) {
				continue;
			}
			if (!$this->has($uid, $file)) {
				$this->config->deleteUserConfig($uid, Application::APP_ID, $key); // the garden was thrown away
				continue;
			}
			// first note the day: rather no mail than the same one every hour
			$this->config->setValueArray($uid, Application::APP_ID, $key, ['last' => $now->format('Y-m-d')] + $set, true);
			$this->send($user, $set, false);
		}
	}

	private function now(string $uid): \DateTimeImmutable {
		return new \DateTimeImmutable('now', $this->zones->getTimeZone(false, $uid));
	}

	/** @param bool $always also when there is nothing to do */
	public function send(IUser $user, array $set, bool $always): bool {
		$to = $user->getEMailAddress();
		if ($to === null || $to === '' || !$this->mailer->validateMailAddress($to)) {
			return false;
		}
		$l = $this->languages->get(Application::APP_ID, $set['lang']);
		$now = $this->now($user->getUID());
		$today = intdiv(gmmktime(0, 0, 0, (int)$now->format('n'), (int)$now->format('j'), (int)$now->format('Y')), 86400);
		$week = array_filter($set['items'], static fn (array $i): bool => $i[0] >= $today && $i[0] < $today + self::WEEK);
		$late = array_filter($set['items'], static fn (array $i): bool => $i[0] < $today && $i[0] >= $today - self::LATE);
		if (!$always && !$week && !$late) {
			return true;
		}
		$mail = $this->mailer->createEMailTemplate('moestuin.week');
		$mail->setSubject($l->t('In the garden this week: %s', [$set['name'] !== '' ? $set['name'] : $l->t('Kitchen garden')]));
		$mail->addHeader();
		$mail->addHeading($l->t('In the garden this week'));
		if (!$week) {
			$mail->addBodyText($l->t('No new jobs this week.'));
		}
		foreach ([$week, $late] as $n => $items) {
			if ($n === 1 && $items) {
				$mail->addBodyText($l->t('Still to do from the last weeks:'));
			}
			usort($items, static fn (array $a, array $b): int => $a[0] <=> $b[0]);
			foreach ($items as [$day, $title]) {
				$mail->addBodyListItem($title, (string)$l->l('date', new \DateTime('@' . ($day * 86400 + 43200)), ['width' => 'full']));
			}
		}
		$mail->addBodyButton($l->t('Open the garden'), $this->urls->linkToRouteAbsolute('moestuin.page.index'));
		$mail->addFooter($l->t('You asked for this mail in the planner. Change it under To do → Calendar and mail.'), $set['lang']);
		try {
			$message = $this->mailer->createMessage();
			$message->setTo([$to => $user->getDisplayName()]);
			$message->useTemplate($mail);
			return $this->mailer->send($message) === [];
		} catch (\Exception $e) {
			$this->log->warning('The week list could not be mailed', ['app' => Application::APP_ID, 'exception' => $e]);
			return false;
		}
	}
}
