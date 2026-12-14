<?php
/**
 * The plugin's text domain.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\I18n;
defined( 'ABSPATH' ) || exit;
final class Loader {
	public const TEXT_DOMAIN = 'blakol-configurator';
	public function register(): void {
		( new ScriptTranslations() )->register();
	}
}
