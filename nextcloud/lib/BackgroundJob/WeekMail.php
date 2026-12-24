<?php

declare(strict_types=1);

namespace OCA\Moestuin\BackgroundJob;

use OCA\Moestuin\AppInfo\Application;
use OCA\Moestuin\Service\Jobs;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\TimedJob;
use OCP\Config\IUserConfig;
use OCP\IUserManager;

/** Looks every hour whose week list has to go out. */
class WeekMail extends TimedJob {
	public function __construct(
		ITimeFactory $time,
		private IUserConfig $config,
		private IUserManager $users,
		private Jobs $jobs,
	) {
		parent::__construct($time);
		$this->setInterval(3600);
	}

	protected function run($argument): void {
		foreach ($this->config->getUserIds(Application::APP_ID) as $uid) {
			$user = $this->users->get($uid);
			if ($user !== null && $user->isEnabled()) {
				$this->jobs->due($user);
			}
		}
	}
}
