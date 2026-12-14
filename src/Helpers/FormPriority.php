<?php
/**
 * The priority a FORM's new assignments are created with.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Helpers;
use Blakol\Configurator\Domain\Form;
defined( 'ABSPATH' ) || exit;
final class FormPriority {
	public const DEFAULT_PRIORITY = 10;
	public const MIN = 1;
	public const MAX = 100;
	public static function default_for_new( Form $form ): int {
		return self::from_settings( $form->settings() );
	}
	public static function from_settings( array $settings ): int {
		if ( ! isset( $settings['priority'] ) || ! is_numeric( $settings['priority'] ) ) {
			return self::DEFAULT_PRIORITY;
		}
		$priority = (int) $settings['priority'];
		return ( $priority >= self::MIN && $priority <= self::MAX )
			? $priority
			: self::DEFAULT_PRIORITY;
	}
}
