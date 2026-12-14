<?php
/**
 * Registers a FORM's translatable strings with the active translation plugin.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\I18n;
use Blakol\Configurator\Database\Repository\FieldRepository;
use Blakol\Configurator\Database\Repository\FormRepository;
use Blakol\Configurator\Database\Repository\StepRepository;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\Domain\Form;
use Blakol\Configurator\Domain\Step;
use Blakol\Configurator\FieldTypes\Concerns\HasOptions;
defined( 'ABSPATH' ) || exit;
final class StringRegistrar {
	use HasOptions {
		HasOptions::normalize_options as public normalize_options_public;
	}
	private const FORMS_PER_PAGE = 100;
	private FormRepository $forms;
	private FieldRepository $fields;
	private StepRepository $steps;
	public function __construct( FormRepository $forms, FieldRepository $fields, StepRepository $steps ) {
		$this->forms  = $forms;
		$this->fields = $fields;
		$this->steps  = $steps;
	}
	public function register_form( int $form_id ): int {
		if ( $form_id < 1 ) {
			return 0;
		}
		if ( ! self::has_listener() ) {
			return 0;
		}
		$count = 0;
		foreach ( $this->strings_for_form( $form_id ) as $name => $value ) {
			// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- WPML's action name; this plugin only calls it.
			do_action( 'wpml_register_single_string', TranslationContext::DOMAIN, (string) $name, $value );
			// phpcs:enable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound
			++$count;
		}
		return $count;
	}
	public function strings_for_form( int $form_id ): array {
		$form = $form_id > 0 ? $this->forms->find( $form_id ) : null;
		return $form instanceof Form ? $this->strings_of( $form ) : [];
	}
	public function strings_for_all_forms(): array {
		$out    = [];
		$offset = 0;
		do {
			$page = $this->forms->all(
				[
					'limit'   => self::FORMS_PER_PAGE,
					'offset'  => $offset,
					'orderby' => 'id',
					'order'   => 'ASC',
				]
			);
			foreach ( $page as $form ) {
				$out += $this->strings_of( $form );
			}
			$offset += self::FORMS_PER_PAGE;
			$full    = count( $page ) === self::FORMS_PER_PAGE;
		} while ( $full );
		return $out;
	}
	private function strings_of( Form $form ): array {
		$form_id = (int) $form->id();
		if ( $form_id < 1 ) {
			return [];
		}
		$out = [];
		self::add( $out, TranslationContext::form_name_key( $form_id ), $form->name() );
		foreach ( $this->fields->find_runtime_fields( $form_id ) as $field ) {
			$this->add_field( $out, $field );
		}
		foreach ( $this->steps->find_by_form( $form_id ) as $step ) {
			$this->add_step( $out, $step );
		}
		return $out;
	}
	private function add_field( array &$out, Field $field ): void {
		$id = $field->id();
		if ( null === $id ) {
			return;
		}
		self::add( $out, TranslationContext::field_label_key( $id ), $field->label() );
		self::add( $out, TranslationContext::field_placeholder_key( $id ), (string) $field->placeholder() );
		self::add( $out, TranslationContext::field_help_key( $id ), (string) $field->help_text() );
		$config = $field->config();
		if ( isset( $config['options'] ) ) {
			$options = self::normalize_options_public( $config['options'] );
			foreach ( $options as $index => $option ) {
				self::add(
					$out,
					TranslationContext::field_option_label_key( $id, $index ),
					(string) ( $option['label'] ?? '' )
				);
			}
		}
	}
	private function add_step( array &$out, Step $step ): void {
		$id = $step->id();
		if ( null === $id ) {
			return;
		}
		self::add( $out, TranslationContext::step_title_key( $id ), (string) $step->title() );
		self::add( $out, TranslationContext::step_description_key( $id ), (string) $step->description() );
		self::add( $out, TranslationContext::step_nav_label_key( $id ), (string) $step->nav_label() );
	}
	private static function add( array &$out, string $name, string $value ): void {
		if ( '' !== $value ) {
			$out[ $name ] = $value;
		}
	}
	private static function has_listener(): bool {
		return false !== has_action( 'wpml_register_single_string' );
	}
}
